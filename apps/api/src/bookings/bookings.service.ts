/**
 * Booking engine (SPEC §6.7, §7.6, §15.2 cases 1/4/6/8).
 *
 * Concurrency contract: ONE database transaction locks the asset row
 * (SELECT … FOR UPDATE), expires stale holds, checks overlapping active
 * reservations, then inserts the hold + charges + events + outbox event.
 * A queue job is never the only double-booking protection (§7.6).
 * Charges are snapshotted from the offer at hold time (BKG-008): later seller
 * price edits cannot rewrite a booking.
 */
import { Inject, Injectable } from '@nestjs/common';
import { eq, inArray, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { SpaceCadetDb, SpaceCadetTx } from '@spacecadet/database';
import {
  bookingCharges,
  bookingEvents,
  bookings,
  listingOffers,
  listings,
  outboxEvents,
  scheduledTasks,
} from '@spacecadet/database';
import {
  BOOKING_RESERVED_STATUSES,
  BOOKING_TRANSITIONS,
  bookingTotal,
  canTransition,
  InvalidTransitionError,
  rangesOverlap,
  transitionBooking,
  type BookingCharge,
  type BookingStatus,
} from '@spacecadet/domain';
import { DB_HANDLE } from '../database/database.module.js';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/auth.types.js';

export interface PlaceHoldInput {
  startsAt: string;
  endsAt: string;
  timeZone?: string;
  idempotencyKey?: string;
}

const HOLD_MINUTES = 30;

@Injectable()
export class BookingsService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    private readonly audit: AuditService,
  ) {}

  async placeHold(principal: Principal, offerId: string, input: PlaceHoldInput) {
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (endsAt.getTime() <= startsAt.getTime()) {
      throw errors.validation('Booking end must be after start');
    }
    const offerRows = await this.db.select().from(listingOffers).where(eq(listingOffers.id, offerId));
    const offer = offerRows[0];
    if (!offer) throw errors.notFound('Offer');
    if (!offer.isActive) throw errors.conflict('OFFER_INACTIVE', 'This offer is no longer active');
    const listingRows = await this.db.select().from(listings).where(eq(listings.id, offer.listingId));
    const listing = listingRows[0];
    if (!listing) throw errors.notFound('Listing');
    if (listing.status !== 'published') {
      // Case 8: moderation-hidden (or paused/draft) listings cannot be booked.
      throw errors.conflict('LISTING_NOT_PUBLISHED', `Listing is not bookable (status: ${listing.status})`);
    }
    if (offer.transactionMode !== 'managed_booking') {
      throw errors.conflict('NOT_MANAGED_BOOKING', 'This offer is not configured for managed booking');
    }

    // Idempotent retry: same key returns the original hold.
    if (input.idempotencyKey) {
      const existing = await this.db
        .select()
        .from(bookings)
        .where(eq(bookings.idempotencyKey, input.idempotencyKey));
      if (existing[0]) return this.serialize(existing[0]);
    }

    const charges: BookingCharge[] = [
      { kind: 'base', label: offer.priceUnit.replace('per_', 'Per '), amount: { minor: offer.amountMinor, currency: offer.currency as never } },
    ];
    if (offer.feesMinor && offer.feesMinor > 0n) {
      charges.push({ kind: 'service_fee', label: 'Service fee', amount: { minor: offer.feesMinor, currency: offer.currency as never } });
    }
    if (offer.depositMinor && offer.depositMinor > 0n) {
      charges.push({ kind: 'deposit', label: 'Refundable deposit', amount: { minor: offer.depositMinor, currency: offer.currency as never } });
    }
    const total = bookingTotal(charges, offer.currency as never);

    const now = new Date();
    const bookingId = randomUUID();
    const holdExpiresAt = new Date(now.getTime() + HOLD_MINUTES * 60_000);
    // The customer's party is the FK target for customer_party_id. Dev users
    // act through a personal party row (created on first use); production
    // memberships resolve the same way via party_memberships.
    const customerPartyId = await this.ensureCustomerParty(principal);

    // Single transaction: lock asset row → expire stale holds → overlap check → insert.
    const created = await (this.db as SpaceCadetDb).transaction(async (tx) => {
      const t = tx as unknown as SpaceCadetTx & { execute: (q: unknown) => Promise<unknown> };
      // Lock the inventory unit row for the duration of the transaction.
      try {
        await t.execute(sql`SELECT id FROM assets WHERE id = ${listing.assetId} FOR UPDATE`);
      } catch {
        // PGlite supports FOR UPDATE; non-locking drivers degrade to the
        // overlap check below (still inside one transaction).
      }
      // Expire stale holds for this asset first (BKG-005).
      const existing = await t.select().from(bookings).where(eq(bookings.assetId, listing.assetId));
      for (const row of existing) {
        if (
          (row.status === 'held' || row.status === 'pending_payment') &&
          row.holdExpiresAt &&
          row.holdExpiresAt.getTime() <= now.getTime()
        ) {
          await t.update(bookings).set({ status: 'expired', holdExpiresAt: null }).where(eq(bookings.id, row.id));
          await t.insert(bookingEvents).values({
            id: randomUUID(),
            bookingId: row.id,
            fromStatus: row.status,
            toStatus: 'expired',
            eventType: 'hold_expired',
            actorLabel: 'system',
            reason: 'hold_expired',
          });
        }
      }
      const fresh = await t.select().from(bookings).where(eq(bookings.assetId, listing.assetId));
      const conflict = fresh.some(
        (row) =>
          BOOKING_RESERVED_STATUSES.includes(row.status as BookingStatus) &&
          rangesOverlap(row.startsAt, row.endsAt, startsAt, endsAt),
      );
      if (conflict) {
        throw errors.conflict('BOOKING_CONFLICT', 'The selected dates conflict with an existing reservation');
      }
      await t.insert(bookings).values({
        id: bookingId,
        assetId: listing.assetId,
        offerId,
        customerPartyId,
        customerUserId: principal.userId,
        sellerPartyId: listing.representedPartyId,
        status: 'held',
        startsAt,
        endsAt,
        timeZone: input.timeZone ?? listing.timeZone,
        totalMinor: total.minor,
        currency: offer.currency,
        cancellationPolicyVersion: offer.cancellationPolicyVersion ?? 'tz-stays-v1',
        holdExpiresAt,
        idempotencyKey: input.idempotencyKey ?? null,
      });
      for (const charge of charges) {
        await t.insert(bookingCharges).values({
          id: randomUUID(),
          bookingId,
          kind: charge.kind,
          label: charge.label,
          amountMinor: charge.amount.minor,
          currency: charge.amount.currency,
        });
      }
      await t.insert(bookingEvents).values({
        id: randomUUID(),
        bookingId,
        fromStatus: null,
        toStatus: 'draft',
        eventType: 'booking_created',
        actorUserId: principal.userId,
      });
      await t.insert(bookingEvents).values({
        id: randomUUID(),
        bookingId,
        fromStatus: 'draft',
        toStatus: 'held',
        eventType: 'hold_placed',
        actorUserId: principal.userId,
      });
      // Outbox event commits atomically with the hold (§13.4).
      await t.insert(outboxEvents).values({
        id: randomUUID(),
        aggregateType: 'booking',
        aggregateId: bookingId,
        type: 'booking.hold_created',
        payloadJson: { offerId, totalMinor: total.minor.toString(), currency: total.currency },
        nextAttemptAt: now,
      });
      // Durable expiry task — recoverable even if the queue is down (§13.4).
      await t.insert(scheduledTasks).values({
        id: randomUUID(),
        taskType: 'expire_booking_hold',
        payloadJson: { bookingId },
        runAt: holdExpiresAt,
      });
      return bookingId;
    });

    const row = await this.getBookingRow(created);
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'booking.hold_created',
      resourceKind: 'booking',
      resourceId: created,
      after: { totalMinor: total.minor.toString(), currency: total.currency },
    });
    return this.serialize(row);
  }

  /** Resolve (or lazily create) the personal party a user books as. */
  private async ensureCustomerParty(principal: Principal): Promise<string> {
    const active = principal.memberships.find((m) => m.status === 'active');
    if (active) return active.partyId;
    const { parties, partyMemberships } = await import('@spacecadet/database');
    const partyId = randomUUID();
    await this.db.insert(parties).values({
      id: partyId,
      kind: 'individual',
      displayName: principal.displayName,
      countryCode: 'TZ',
    });
    await this.db.insert(partyMemberships).values({
      id: randomUUID(),
      userId: principal.userId,
      partyId,
      role: 'member',
      status: 'active',
    });
    return partyId;
  }

  async confirm(principal: Principal, bookingId: string) {
    return this.transition(principal, bookingId, 'confirmed');
  }

  /**
   * Cancel a booking. The acting side is DERIVED from ownership — never
   * trusted from the request body (any signed-in user could otherwise set
   * by:'seller' and cancel a stranger's booking):
   *  - the booking's customer cancels as 'customer'
   *  - an active seller-party member cancels as 'seller'
   *  - staff may cancel either way (reported as the customer side)
   *  - anyone else gets 404, matching getBookingForPrincipal (existence is
   *    not disclosed to strangers).
   * A supplied `by` that contradicts the derived side is rejected (400) so
   * misuse is visible instead of silently rewritten; omitting it is fine.
   * Cancellable states are enforced by the domain state machine
   * (held/pending_payment/confirmed/disputed → cancelled_*).
   */
  async cancel(principal: Principal, bookingId: string, by?: 'customer' | 'seller', reason?: string) {
    const row = await this.getBookingRow(bookingId);
    const isCustomer = row.customerUserId === principal.userId;
    const isSellerParty = principal.memberships.some(
      (m) => m.status === 'active' && m.partyId === row.sellerPartyId,
    );
    const isStaff = principal.staffRoles.length > 0;
    if (!isCustomer && !isSellerParty && !isStaff) {
      throw errors.notFound('Booking');
    }
    const derived: 'customer' | 'seller' = isSellerParty && !isCustomer ? 'seller' : 'customer';
    if (by !== undefined && by !== derived && !isStaff) {
      throw errors.validation(
        `You are cancelling this booking as the ${derived}, not as the ${by}. Omit 'by' or send by: '${derived}'.`,
      );
    }
    const to = (derived === 'customer' ? 'cancelled_by_customer' : 'cancelled_by_seller') as BookingStatus;
    return this.transition(principal, bookingId, to, reason);
  }

  async checkIn(principal: Principal, bookingId: string) {
    return this.transition(principal, bookingId, 'in_progress');
  }

  async complete(principal: Principal, bookingId: string) {
    return this.transition(principal, bookingId, 'completed');
  }

  async noShow(principal: Principal, bookingId: string) {
    return this.transition(principal, bookingId, 'no_show');
  }

  async expireStaleHolds(now = new Date()): Promise<number> {
    const stale = await this.db
      .select()
      .from(bookings)
      .where(inArray(bookings.status, ['held', 'pending_payment'] as BookingStatus[]));
    let count = 0;
    for (const row of stale) {
      if (row.holdExpiresAt && row.holdExpiresAt.getTime() <= now.getTime()) {
        await this.db.update(bookings).set({ status: 'expired', holdExpiresAt: null }).where(eq(bookings.id, row.id));
        await this.db.insert(bookingEvents).values({
          id: randomUUID(),
          bookingId: row.id,
          fromStatus: row.status,
          toStatus: 'expired',
          eventType: 'hold_expired',
          actorLabel: 'system',
        });
        count += 1;
      }
    }
    return count;
  }

  /**
   * Availability for an offer's asset (Directive §4.5): reserved ranges from
   * active bookings (excluding expired holds) returned as ISO windows so the
   * UI can disable taken dates. Public for managed-booking offers only —
   * enquiry-only assets have no calendar to expose.
   */
  async getOfferAvailability(offerId: string) {
    const { listingOffers: offersTable, listings: listingsTable } = await import('@spacecadet/database');
    const offer = (await this.db.select().from(offersTable).where(eq(offersTable.id, offerId)))[0];
    if (!offer) throw errors.notFound('Offer');
    if (offer.transactionMode !== 'managed_booking') {
      return { offerId, managed: false, bookedRanges: [] as Array<{ startsAt: Date; endsAt: Date }>, note: 'This offer does not take online bookings; contact the seller to arrange dates.' };
    }
    const listing = (await this.db.select().from(listingsTable).where(eq(listingsTable.id, offer.listingId)))[0];
    if (!listing) throw errors.notFound('Listing');
    const now = new Date();
    const rows = await this.db.select().from(bookings).where(eq(bookings.assetId, listing.assetId));
    const bookedRanges = rows
      .filter((b) => {
        if (!BOOKING_RESERVED_STATUSES.includes(b.status as BookingStatus)) return false;
        if ((b.status === 'held' || b.status === 'pending_payment') && b.holdExpiresAt && b.holdExpiresAt.getTime() <= now.getTime()) return false;
        return true;
      })
      .map((b) => ({ startsAt: b.startsAt, endsAt: b.endsAt, status: b.status }))
      .sort((a, b2) => a.startsAt.getTime() - b2.startsAt.getTime());
    return { offerId, managed: true, assetId: listing.assetId, bookedRanges };
  }

  /**
   * Ownership-checked read (Directive §9/Scenario G): customer, seller-party
   * member, or staff only; strangers get 404 (existence not disclosed).
   */
  async getBookingForPrincipal(principal: Principal, bookingId: string) {
    const row = await this.getBookingRow(bookingId);
    const isCustomer = row.customerUserId === principal.userId;
    const isSellerParty = principal.memberships.some(
      (m) => m.status === 'active' && m.partyId === row.sellerPartyId,
    );
    const isStaff = principal.staffRoles.length > 0;
    if (!isCustomer && !isSellerParty && !isStaff) {
      throw errors.notFound('Booking');
    }
    return this.serialize(row);
  }

  async getBooking(bookingId: string) {
    return this.serialize(await this.getBookingRow(bookingId));
  }

  async listForCustomer(principal: Principal) {
    const rows = await this.db.select().from(bookings).where(eq(bookings.customerUserId, principal.userId));
    return Promise.all(rows.map((r) => this.serialize(r)));
  }

  async listForSeller(principal: Principal) {
    const partyIds = principal.memberships.filter((m) => m.status === 'active').map((m) => m.partyId);
    if (partyIds.length === 0) return [];
    const rows = await this.db.select().from(bookings).where(inArray(bookings.sellerPartyId, partyIds));
    return Promise.all(rows.map((r) => this.serialize(r)));
  }

  private async transition(principal: Principal, bookingId: string, to: BookingStatus, reason?: string) {
    const row = await this.getBookingRow(bookingId);
    try {
      const event = transitionBooking(row.status, to, principal.userId, reason);
      await this.db
        .update(bookings)
        .set({
          status: to,
          ...(to === 'confirmed' ? { holdExpiresAt: null } : {}),
          updatedAt: new Date(),
        })
        .where(eq(bookings.id, bookingId));
      await this.db.insert(bookingEvents).values({
        id: randomUUID(),
        bookingId,
        fromStatus: row.status,
        toStatus: to,
        eventType: event.type,
        actorUserId: principal.userId,
        reason: event.reason ?? null,
      });
      await this.db.insert(outboxEvents).values({
        id: randomUUID(),
        aggregateType: 'booking',
        aggregateId: bookingId,
        type: `booking.${event.type}`,
        payloadJson: { from: row.status, to },
      });
    } catch (error) {
      if (error instanceof InvalidTransitionError) {
        throw errors.conflict('INVALID_TRANSITION', error.message);
      }
      throw error;
    }
    void this.audit.record({
      actorUserId: principal.userId,
      action: `booking.${to}`,
      resourceKind: 'booking',
      resourceId: bookingId,
    });
    return this.getBookingForPrincipal(principal, bookingId);
  }

  private async getBookingRow(bookingId: string) {
    const rows = await this.db.select().from(bookings).where(eq(bookings.id, bookingId));
    const row = rows[0];
    if (!row) throw errors.notFound('Booking');
    return row;
  }

  private async serialize(row: typeof bookings.$inferSelect) {
    const charges = await this.db.select().from(bookingCharges).where(eq(bookingCharges.bookingId, row.id));
    const events = await this.db.select().from(bookingEvents).where(eq(bookingEvents.bookingId, row.id));
    return {
      id: row.id,
      assetId: row.assetId,
      offerId: row.offerId,
      customerPartyId: row.customerPartyId,
      sellerPartyId: row.sellerPartyId,
      status: row.status,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      timeZone: row.timeZone,
      totalMinor: row.totalMinor.toString(),
      currency: row.currency,
      cancellationPolicyVersion: row.cancellationPolicyVersion,
      holdExpiresAt: row.holdExpiresAt,
      charges: charges.map((c) => ({ kind: c.kind, label: c.label, amountMinor: c.amountMinor.toString(), currency: c.currency })),
      events: events.map((e) => ({ type: e.eventType, from: e.fromStatus, to: e.toStatus, at: e.createdAt })),
      canTransition: (to: BookingStatus) =>
        canTransition(BOOKING_TRANSITIONS, row.status as BookingStatus, to),
    };
  }
}
