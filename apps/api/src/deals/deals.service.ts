/**
 * Negotiation & deals (SPEC §6.6 DEAL-001…008).
 * Offers are immutable records; acceptance snapshots terms into a deal.
 * A deal NEVER implies legal ownership transfer or cleared funds (DEAL-006) —
 * `reported_completed` is a customer-reported outcome for analytics only.
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  dealEvents,
  deals,
  enquiries,
  negotiationOffers,
} from '@spacecadet/database';
import {
  assertTransition,
  DEAL_TRANSITIONS,
  type DealStatus,
} from '@spacecadet/domain';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/auth.types.js';

@Injectable()
export class DealsService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    private readonly audit: AuditService,
  ) {}

  async submitNegotiationOffer(
    principal: Principal,
    enquiryId: string,
    input: { amountMinor: string; currency: string; terms?: Record<string, unknown>; expiresAt?: string },
  ) {
    const enquiryRows = await this.db.select().from(enquiries).where(eq(enquiries.id, enquiryId));
    const enquiry = enquiryRows[0];
    if (!enquiry) throw errors.notFound('Enquiry');
    const id = randomUUID();
    await this.db.insert(negotiationOffers).values({
      id,
      enquiryId,
      offerId: enquiry.offerId,
      madeByUserId: principal.userId,
      amountMinor: BigInt(input.amountMinor),
      currency: input.currency,
      termsJson: input.terms ?? {},
      status: 'submitted',
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'negotiation.submitted',
      resourceKind: 'enquiry',
      resourceId: enquiryId,
      after: { negotiationOfferId: id },
    });
    return { id, enquiryId, status: 'submitted' };
  }

  async respondToOffer(
    principal: Principal,
    negotiationOfferId: string,
    response: 'accepted' | 'rejected' | 'countered',
    counterAmountMinor?: string,
    counterCurrency?: string,
  ) {
    const rows = await this.db
      .select()
      .from(negotiationOffers)
      .where(eq(negotiationOffers.id, negotiationOfferId));
    const offer = rows[0];
    if (!offer) throw errors.notFound('Negotiation offer');
    if (offer.status !== 'submitted') {
      throw errors.conflict('OFFER_ALREADY_DECIDED', 'This negotiation offer has already been decided');
    }
    if (offer.expiresAt && offer.expiresAt.getTime() < Date.now() && response === 'accepted') {
      throw errors.conflict('OFFER_EXPIRED', 'This negotiation offer has expired');
    }
    await this.db
      .update(negotiationOffers)
      .set({ status: response })
      .where(eq(negotiationOffers.id, negotiationOfferId));

    if (response === 'accepted') {
      const enquiryRows = await this.db.select().from(enquiries).where(eq(enquiries.id, offer.enquiryId));
      const enquiry = enquiryRows[0];
      const dealId = randomUUID();
      await this.db.insert(deals).values({
        id: dealId,
        enquiryId: offer.enquiryId,
        negotiationOfferId: offer.id,
        buyerPartyId: enquiry?.customerPartyId ?? null,
        sellerPartyId: enquiry?.assignedPartyId ?? null,
        status: 'accepted',
        acceptedAmountMinor: offer.amountMinor,
        acceptedCurrency: offer.currency,
        // Snapshot: later edits to the offer row (there are none — immutable) or
        // listing price cannot rewrite accepted terms (DEAL-004).
        acceptedTermsJson: { ...(offer.termsJson as object), snapshotAt: new Date().toISOString() },
      });
      await this.db.insert(dealEvents).values({
        id: randomUUID(),
        dealId,
        fromStatus: null,
        toStatus: 'accepted',
        actorUserId: principal.userId,
        notes: 'Terms accepted (record only — not payment or legal transfer)',
      });
      void this.audit.record({
        actorUserId: principal.userId,
        action: 'deal.accepted',
        resourceKind: 'deal',
        resourceId: dealId,
        after: { amountMinor: offer.amountMinor.toString(), currency: offer.currency },
      });
      return { negotiationOfferId, status: 'accepted', dealId };
    }

    if (response === 'countered') {
      if (!counterAmountMinor || !counterCurrency) {
        throw errors.validation('Counteroffer amount and currency are required');
      }
      const counterId = randomUUID();
      await this.db.insert(negotiationOffers).values({
        id: counterId,
        enquiryId: offer.enquiryId,
        offerId: offer.offerId,
        parentNegotiationOfferId: offer.id,
        madeByUserId: principal.userId,
        amountMinor: BigInt(counterAmountMinor),
        currency: counterCurrency,
        termsJson: {},
        status: 'submitted',
      });
      return { negotiationOfferId, status: 'countered', counterOfferId: counterId };
    }

    return { negotiationOfferId, status: 'rejected' };
  }

  async listEnquiryOffers(enquiryId: string) {
    return this.db
      .select()
      .from(negotiationOffers)
      .where(eq(negotiationOffers.enquiryId, enquiryId))
      .orderBy(desc(negotiationOffers.createdAt));
  }

  /** Participant-checked read (Scenario G): buyer/seller party members or staff. */
  async getDealForPrincipal(principal: Principal, dealId: string) {
    const rows = await this.db.select().from(deals).where(eq(deals.id, dealId));
    const deal = rows[0];
    if (!deal) throw errors.notFound('Deal');
    const myPartyIds = new Set(principal.memberships.filter((m) => m.status === 'active').map((m) => m.partyId));
    const isParty =
      (deal.buyerPartyId !== null && myPartyIds.has(deal.buyerPartyId)) ||
      (deal.sellerPartyId !== null && myPartyIds.has(deal.sellerPartyId));
    // Enquiry linkage: the customer on the originating enquiry is a party too.
    let isEnquiryCustomer = false;
    if (deal.enquiryId) {
      const eqRows = await this.db.select().from(enquiries).where(eq(enquiries.id, deal.enquiryId));
      isEnquiryCustomer = eqRows[0]?.customerUserId === principal.userId;
    }
    if (!isParty && !isEnquiryCustomer && principal.staffRoles.length === 0) {
      throw errors.notFound('Deal');
    }
    return this.getDeal(dealId);
  }

  async getDeal(dealId: string) {
    const rows = await this.db.select().from(deals).where(eq(deals.id, dealId));
    const deal = rows[0];
    if (!deal) throw errors.notFound('Deal');
    const events = await this.db
      .select()
      .from(dealEvents)
      .where(eq(dealEvents.dealId, dealId))
      .orderBy(dealEvents.createdAt);
    return { ...deal, acceptedAmountMinor: deal.acceptedAmountMinor?.toString() ?? null, events };
  }

  async transitionDeal(principal: Principal, dealId: string, to: DealStatus, notes?: string) {
    const rows = await this.db.select().from(deals).where(eq(deals.id, dealId));
    const deal = rows[0];
    if (!deal) throw errors.notFound('Deal');
    assertTransition('deal', DEAL_TRANSITIONS, deal.status, to);
    await this.db.update(deals).set({ status: to, updatedAt: new Date() }).where(eq(deals.id, dealId));
    await this.db.insert(dealEvents).values({
      id: randomUUID(),
      dealId,
      fromStatus: deal.status,
      toStatus: to,
      actorUserId: principal.userId,
      notes: notes ?? null,
    });
    return { id: dealId, status: to };
  }

  async listDealsForUser(principal: Principal) {
    const customerEnquiries = await this.db
      .select()
      .from(enquiries)
      .where(eq(enquiries.customerUserId, principal.userId));
    const ids = new Set(customerEnquiries.map((e) => e.id));
    const all = await this.db.select().from(deals);
    return all.filter((d) => (d.enquiryId && ids.has(d.enquiryId)) || d.buyerPartyId === principal.userId);
  }
}
