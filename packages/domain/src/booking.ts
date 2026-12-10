/**
 * Booking inventory core (SPEC §6.7, §7.6, §15.2 cases 1/4/6/8).
 *
 * Availability is per individual asset/unit (v1, ADR-011). The in-memory
 * overlap guard here mirrors — and is proven against — the transactional
 * database guard in the persistence layer: lock the asset row, expire stale
 * holds, check overlapping active reservations, create the hold, all in one
 * transaction. A delayed queue job is never the only double-booking defence.
 */
import { addMoney, type Money } from './money.js';
import {
  BOOKING_RESERVED_STATUSES,
  BOOKING_TERMINAL_STATUSES,
  transitionBooking,
  type BookingEvent,
  type BookingStatus,
} from './state-machines.js';

export interface BookingCharge {
  readonly kind: 'base' | 'cleaning_fee' | 'service_fee' | 'deposit' | 'tax' | 'platform_fee' | 'discount';
  readonly label: string;
  readonly amount: Money;
}

export interface BookingRecord {
  readonly id: string;
  readonly assetId: string;
  readonly offerId: string;
  readonly listingId: string;
  readonly customerPartyId: string;
  readonly sellerPartyId: string;
  status: BookingStatus;
  /** Snapshotted at hold creation; later price edits never mutate these (BKG-008). */
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly timeZone: string;
  readonly charges: readonly BookingCharge[];
  readonly total: Money;
  readonly currency: Money['currency'];
  readonly cancellationPolicyVersion: string;
  /** Hold expiry (BKG-005). Null once confirmed/terminal. */
  holdExpiresAt: Date | null;
  readonly events: BookingEvent[];
}

export interface AvailabilityWindow {
  readonly startsAt: Date;
  readonly endsAt: Date;
}

/** Half-open range overlap: [aStart,aEnd) vs [bStart,bEnd). Touching edges do not overlap. */
export function rangesOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

export function isReservedStatus(status: BookingStatus): boolean {
  return BOOKING_RESERVED_STATUSES.includes(status);
}

/**
 * Conservative overlap test: an existing booking blocks a new one when it
 * reserves the unit at `now` — respecting hold expiry (an expired-but-not-yet
 * swept hold cannot block forever, BKG-005).
 */
export function bookingBlocksRange(
  existing: Pick<BookingRecord, 'status' | 'startsAt' | 'endsAt' | 'holdExpiresAt'>,
  start: Date,
  end: Date,
  now: Date,
): boolean {
  if (BOOKING_TERMINAL_STATUSES.includes(existing.status)) return false;
  if (
    (existing.status === 'held' || existing.status === 'pending_payment') &&
    existing.holdExpiresAt !== null &&
    existing.holdExpiresAt.getTime() <= now.getTime()
  ) {
    return false;
  }
  if (!isReservedStatus(existing.status)) return false;
  return rangesOverlap(existing.startsAt, existing.endsAt, start, end);
}

export interface HoldRequest {
  readonly assetId: string;
  readonly offerId: string;
  readonly listingId: string;
  readonly listingStatus: string;
  readonly transactionMode: string;
  readonly canManageBookings: boolean;
  readonly customerPartyId: string;
  readonly sellerPartyId: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly timeZone: string;
  readonly charges: readonly BookingCharge[];
  readonly cancellationPolicyVersion: string;
  readonly holdMinutes?: number;
  readonly now?: Date;
}

export interface BookingInventory {
  listForAsset(assetId: string): BookingRecord[];
  insert(booking: BookingRecord): void;
  update(booking: BookingRecord): void;
}

/** Total = sum(base + fees + taxes) - discounts. Deposits are held, not charged. */
export function bookingTotal(charges: readonly BookingCharge[], currency: Money['currency']): Money {
  let total = { minor: 0n, currency };
  for (const charge of charges) {
    if (charge.kind === 'deposit') continue;
    if (charge.amount.currency !== currency) {
      throw new Error(`Charge ${charge.label} currency mismatch`);
    }
    total = charge.kind === 'discount'
      ? { minor: total.minor - charge.amount.minor, currency }
      : addMoney(total, charge.amount);
  }
  return Object.freeze(total);
}

export class BookingConflictError extends Error {
  constructor(assetId: string) {
    super(`Asset ${assetId} already has an active reservation overlapping the requested range`);
    this.name = 'BookingConflictError';
  }
}

/**
 * Place a time-limited hold. Enforces:
 *  - listing must be published and offer must be managed_booking (BKG-001, case 8)
 *  - no overlapping active reservation for the same unit (BKG-004, case 1)
 *  - price/policy snapshot frozen at creation (BKG-008, case 6)
 *  - explicit hold expiry (BKG-005)
 * The DB-backed implementation wraps this logic in one transaction with a row
 * lock on the asset; this pure core is the specification of that transaction.
 */
export function placeHold(inventory: BookingInventory, request: HoldRequest): BookingRecord {
  const now = request.now ?? new Date();
  if (request.listingStatus !== 'published') {
    throw new Error(`Listing is not published (status: ${request.listingStatus}); booking cannot be created`);
  }
  if (request.transactionMode !== 'managed_booking' || !request.canManageBookings) {
    throw new Error('This offer is not configured for managed booking');
  }
  if (request.endsAt.getTime() <= request.startsAt.getTime()) {
    throw new Error('Booking end must be after start');
  }
  const conflict = inventory
    .listForAsset(request.assetId)
    .some((existing) => bookingBlocksRange(existing, request.startsAt, request.endsAt, now));
  if (conflict) throw new BookingConflictError(request.assetId);

  const total = bookingTotal(request.charges, request.charges[0]?.amount.currency ?? 'TZS');
  const holdMinutes = request.holdMinutes ?? 30;
  const booking: BookingRecord = {
    id: `bk_${now.getTime().toString(36)}_${Math.floor(Math.random() * 1e9).toString(36)}`,
    assetId: request.assetId,
    offerId: request.offerId,
    listingId: request.listingId,
    customerPartyId: request.customerPartyId,
    sellerPartyId: request.sellerPartyId,
    status: 'held',
    startsAt: new Date(request.startsAt),
    endsAt: new Date(request.endsAt),
    timeZone: request.timeZone,
    charges: request.charges.map((c) => ({ ...c, amount: { ...c.amount } })),
    total,
    currency: total.currency,
    cancellationPolicyVersion: request.cancellationPolicyVersion,
    holdExpiresAt: new Date(now.getTime() + holdMinutes * 60_000),
    events: [
      Object.freeze({
        type: 'booking_created' as const,
        from: null,
        to: 'draft' as const,
        actorId: request.customerPartyId,
        at: now,
      }),
      Object.freeze({
        type: 'hold_placed' as const,
        from: 'draft' as const,
        to: 'held' as const,
        actorId: request.customerPartyId,
        at: now,
      }),
    ],
  };
  inventory.insert(booking);
  return booking;
}

/** Expire a stale hold (BKG-005). Returns the transition event, or null if not expirable. */
export function expireHoldIfStale(booking: BookingRecord, now: Date = new Date()): BookingEvent | null {
  if (booking.holdExpiresAt === null) return null;
  if (booking.holdExpiresAt.getTime() > now.getTime()) return null;
  if (booking.status !== 'held' && booking.status !== 'pending_payment') return null;
  const event = transitionBooking(booking.status, 'expired', 'system', 'hold_expired', now);
  booking.status = 'expired';
  booking.holdExpiresAt = null;
  booking.events.push(event);
  return event;
}

/** Payment failure releases the hold per policy (case 4). */
export function releaseHoldOnPaymentFailure(booking: BookingRecord, actorId: string): BookingEvent {
  const event = transitionBooking(booking.status, 'payment_failed', actorId, 'payment_failed', new Date());
  booking.status = 'payment_failed';
  booking.holdExpiresAt = null;
  booking.events.push(event);
  return event;
}
