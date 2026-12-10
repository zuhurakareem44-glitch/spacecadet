/**
 * CRM: enquiries, conversations, viewings (SPEC §6.5 CRM-001…010).
 * - Enquiries target a published offer and route to the responsible party.
 * - Conversations are participant-only (plus authorized support observers).
 * - Contact details stay behind explicit consent (CRM-006).
 * - Anti-spam: new-accounts enquiries are rate-limited per user (CRM-010).
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, desc, eq } from 'drizzle-orm';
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
    const recent = await this.db
      .select()
      .from(enquiries)
      .where(eq(enquiries.customerUserId, principal.userId));
    const withinHour = recent.filter(
      (e) => Date.now() - e.createdAt.getTime() < 60 * 60 * 1000,
    ).length;
    if (withinHour >= 20) {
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
    await this.db.insert(conversationParticipants).values([
      { id: randomUUID(), conversationId, userId: principal.userId, role: 'participant' },
    ]);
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
    assertTransition('enquiry', ENQUIRY_TRANSITIONS, enquiry.status, to);
    await this.db.update(enquiries).set({ status: to, updatedAt: new Date() }).where(eq(enquiries.id, enquiryId));
    return { ...enquiry, status: to };
  }

  async sendMessage(principal: Principal, conversationId: string, body: string) {
    await this.assertParticipant(principal, conversationId);
    const id = randomUUID();
    await this.db.insert(messages).values({
      id,
      conversationId,
      senderUserId: principal.userId,
      body,
      moderationState: 'active',
    });
    return { id, conversationId, body, createdAt: new Date() };
  }

  async listMessages(principal: Principal, conversationId: string) {
    await this.assertParticipant(principal, conversationId);
    return this.db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(messages.createdAt);
  }

  async listConversations(principal: Principal) {
    const parts = await this.db
      .select()
      .from(conversationParticipants)
      .where(eq(conversationParticipants.userId, principal.userId));
    const ids = parts.map((p) => p.conversationId);
    if (ids.length === 0) return [];
    const rows = await this.db.select().from(conversations);
    return rows.filter((c) => ids.includes(c.id));
  }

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
    const rows = await this.db
      .select()
      .from(conversationParticipants)
      .where(
        and(
          eq(conversationParticipants.conversationId, conversationId),
          eq(conversationParticipants.userId, principal.userId),
        ),
      );
    if (rows.length === 0) {
      const isSupport = principal.staffRoles.includes('support_agent') || principal.staffRoles.includes('platform_administrator');
      if (!isSupport) throw errors.forbidden('You are not a participant in this conversation');
    }
  }

  private assertPartyMember(principal: Principal, partyId: string): void {
    const ok = principal.memberships.some((m) => m.partyId === partyId && m.status === 'active');
    if (!ok) throw errors.forbidden('Not a member of the responsible organization');
  }
}
