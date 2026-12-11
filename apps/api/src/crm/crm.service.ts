/**
 * CRM: enquiries, conversations, viewings (SPEC §6.5 CRM-001…010).
 * - Enquiries target a published offer and route to the responsible party.
 * - Conversations are participant-only (plus authorized support observers).
 * - Contact details stay behind explicit consent (CRM-006).
 * - Anti-spam: new-accounts enquiries are rate-limited per user (CRM-010).
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, desc, eq, gt, inArray, or } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  conversationParticipants,
  conversations,
  enquiries,
  listingOffers,
  listings,
  messages,
  viewings,
} from '@spacecadet/database';
import {
  assertTransition,
  ENQUIRY_TRANSITIONS,
  VIEWING_TRANSITIONS,
  type EnquiryStatus,
  type ViewingStatus,
} from '@spacecadet/domain';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/auth.types.js';

@Injectable()
export class CrmService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    private readonly audit: AuditService,
  ) {}

  async createEnquiry(principal: Principal, offerId: string, message?: string) {
    const offerRows = await this.db.select().from(listingOffers).where(eq(listingOffers.id, offerId));
    const offer = offerRows[0];
    if (!offer) throw errors.notFound('Offer');
    const listingRows = await this.db.select().from(listings).where(eq(listings.id, offer.listingId));
    const listing = listingRows[0];
    if (!listing) throw errors.notFound('Listing');
    if (listing.status !== 'published') {
      throw errors.conflict('LISTING_NOT_AVAILABLE', 'This listing is not currently available for enquiries');
    }
    // CRM-010 anti-spam: cap fresh enquiries per user per hour.
    const since = new Date(Date.now() - 60 * 60 * 1000);
    const recent = await this.db
      .select({ id: enquiries.id })
      .from(enquiries)
      .where(and(eq(enquiries.customerUserId, principal.userId), gt(enquiries.createdAt, since)));
    if (recent.length >= 20) {
      throw errors.unavailable('Enquiry limit reached for this hour; please try again later');
    }
    const id = randomUUID();
    await this.db.insert(enquiries).values({
      id,
      offerId,
      customerUserId: principal.userId,
      assignedPartyId: listing.representedPartyId,
      status: 'new',
      message: message ?? null,
      sourceChannel: 'web',
    });
    const conversationId = randomUUID();
    await this.db.insert(conversations).values({ id: conversationId, enquiryId: id });
    // BOTH sides join the conversation: the customer, plus the responsible
    // selling party so it can reply (CRM-002/004). Without the seller row,
    // sellers could never read or answer — a core-flow break found in audit.
    const participants: Array<{ id: string; conversationId: string; userId: string | null; partyId: string | null; role: string }> = [
      { id: randomUUID(), conversationId, userId: principal.userId, partyId: null, role: 'participant' },
      { id: randomUUID(), conversationId, userId: null, partyId: listing.representedPartyId, role: 'participant' },
    ];
    // Also add the party's active members as user-participants so individual
    // sellers (party members) can reply directly.
    const { partyMemberships } = await import('@spacecadet/database');
    const memberRows = await this.db
      .select()
      .from(partyMemberships)
      .where(eq(partyMemberships.partyId, listing.representedPartyId));
    for (const member of memberRows) {
      if (member.status === 'active') {
        participants.push({
          id: randomUUID(),
          conversationId,
          userId: member.userId,
          partyId: listing.representedPartyId,
          role: 'participant',
        });
      }
    }
    await this.db.insert(conversationParticipants).values(participants);
    const openingText = message?.trim();
    if (openingText) {
      await this.db.insert(messages).values({
        id: randomUUID(),
        conversationId,
        senderUserId: principal.userId,
        body: openingText,
        moderationState: 'active',
      });
    }
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'enquiry.created',
      resourceKind: 'enquiry',
      resourceId: id,
    });
    return { id, offerId, status: 'new' as EnquiryStatus, conversationId };
  }

  async listSellerEnquiries(principal: Principal, partyId: string) {
    this.assertPartyMember(principal, partyId);
    const rows = await this.db
      .select()
      .from(enquiries)
      .where(eq(enquiries.assignedPartyId, partyId))
      .orderBy(desc(enquiries.createdAt));
    return rows;
  }

  async listCustomerEnquiries(principal: Principal) {
    return this.db
      .select()
      .from(enquiries)
      .where(eq(enquiries.customerUserId, principal.userId))
      .orderBy(desc(enquiries.createdAt));
  }

  async transitionEnquiry(principal: Principal, enquiryId: string, to: EnquiryStatus) {
    const rows = await this.db.select().from(enquiries).where(eq(enquiries.id, enquiryId));
    const enquiry = rows[0];
    if (!enquiry) throw errors.notFound('Enquiry');
    // IDOR guard (found in audit): only the customer or an active member of
    // the assigned seller party may move an enquiry's status.
    const isCustomer = enquiry.customerUserId === principal.userId;
    if (!isCustomer) this.assertPartyMember(principal, enquiry.assignedPartyId);
    assertTransition('enquiry', ENQUIRY_TRANSITIONS, enquiry.status, to);
    await this.db.update(enquiries).set({ status: to, updatedAt: new Date() }).where(eq(enquiries.id, enquiryId));
    return { ...enquiry, status: to };
  }

  // sendMessage/listMessages/listConversations moved to MessagingService
  // (apps/api/src/messaging) — the bare-row handlers were superseded by the
  // inbox/thread contract with read receipts, blocks, and rate limits.

  async requestViewing(
    principal: Principal,
    enquiryId: string,
    input: { proposedStartAt: string; meetingKind?: string; notes?: string },
  ) {
    const rows = await this.db.select().from(enquiries).where(eq(enquiries.id, enquiryId));
    const enquiry = rows[0];
    if (!enquiry) throw errors.notFound('Enquiry');
    if (enquiry.customerUserId !== principal.userId) {
      this.assertPartyMember(principal, enquiry.assignedPartyId);
    }
    const id = randomUUID();
    await this.db.insert(viewings).values({
      id,
      enquiryId,
      status: 'proposed',
      proposedStartAt: new Date(input.proposedStartAt),
      meetingKind: input.meetingKind ?? 'in_person',
      notes: input.notes ?? null,
      timeZone: 'Africa/Dar_es_Salaam',
    });
    return { id, enquiryId, status: 'proposed' as ViewingStatus };
  }

  async transitionViewing(principal: Principal, viewingId: string, to: ViewingStatus) {
    const rows = await this.db.select().from(viewings).where(eq(viewings.id, viewingId));
    const viewing = rows[0];
    if (!viewing) throw errors.notFound('Viewing');
    // IDOR guard (found in audit): resolve the parent enquiry and require
    // the customer or an active member of the assigned seller party.
    const enquiryRows = await this.db.select().from(enquiries).where(eq(enquiries.id, viewing.enquiryId));
    const enquiry = enquiryRows[0];
    if (!enquiry) throw errors.notFound('Enquiry');
    const isCustomer = enquiry.customerUserId === principal.userId;
    if (!isCustomer) this.assertPartyMember(principal, enquiry.assignedPartyId);
    assertTransition('viewing', VIEWING_TRANSITIONS, viewing.status, to);
    await this.db
      .update(viewings)
      .set({
        status: to,
        ...(to === 'confirmed' ? { confirmedStartAt: viewing.proposedStartAt } : {}),
        updatedAt: new Date(),
      })
      .where(eq(viewings.id, viewingId));
    return { ...viewing, status: to };
  }

  private async assertParticipant(principal: Principal, conversationId: string): Promise<void> {
    const all = await this.db
      .select()
      .from(conversationParticipants)
      .where(eq(conversationParticipants.conversationId, conversationId));
    const mine = all.some((p) => p.userId === principal.userId);
    // Party-level participation: any active member of the seller party row.
    const partyIds = new Set(all.flatMap((p) => (p.partyId ? [p.partyId] : [])));
    const viaParty = principal.memberships.some(
      (m) => m.status === 'active' && partyIds.has(m.partyId),
    );
    if (!mine && !viaParty) {
      const isSupport = principal.staffRoles.includes('support_agent') || principal.staffRoles.includes('platform_administrator');
      if (!isSupport) throw errors.forbidden('You are not a participant in this conversation');
    }
  }

  private assertPartyMember(principal: Principal, partyId: string): void {
    const ok = principal.memberships.some((m) => m.partyId === partyId && m.status === 'active');
    if (!ok) throw errors.forbidden('Not a member of the responsible organization');
  }
}
