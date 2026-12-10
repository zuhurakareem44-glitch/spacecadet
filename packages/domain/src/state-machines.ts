/**
 * Explicit lifecycle state machines (SPEC §6.7 booking, §6.6 deals, §6.3 listings,
 * §6.8 payments). Transitions are validated server-side; every transition must be
 * persisted as an event by the caller. `refunded` is a payment/refund state and
 * must never erase booking history (SPEC §6.7).
 */

export class InvalidTransitionError extends Error {
  readonly from: string;
  readonly to: string;
  constructor(machine: string, from: string, to: string) {
    super(`${machine}: transition ${from} -> ${to} is not allowed`);
    this.name = 'InvalidTransitionError';
    this.from = from;
    this.to = to;
  }
}

export type TransitionMap<S extends string> = Readonly<Record<S, readonly S[]>>;

export function assertTransition<S extends string>(
  machine: string,
  map: TransitionMap<S>,
  from: S,
  to: S,
): void {
  if (!map[from]?.includes(to)) throw new InvalidTransitionError(machine, from, to);
}

export function canTransition<S extends string>(
  map: TransitionMap<S>,
  from: S,
  to: S,
): boolean {
  return map[from]?.includes(to) ?? false;
}

// ---------------------------------------------------------------------------
// Booking (SPEC §6.7): draft → held/pending_payment → confirmed → in_progress → completed
// ---------------------------------------------------------------------------

export type BookingStatus =
  | 'draft'
  | 'held'
  | 'pending_payment'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'expired'
  | 'payment_failed'
  | 'cancelled_by_customer'
  | 'cancelled_by_seller'
  | 'no_show'
  | 'disputed';

/** `held` and `pending_payment` both represent an active hold reserving the unit. */
export const BOOKING_ACTIVE_HOLD_STATUSES: readonly BookingStatus[] = ['held', 'pending_payment'];
export const BOOKING_RESERVED_STATUSES: readonly BookingStatus[] = [
  'held',
  'pending_payment',
  'confirmed',
  'in_progress',
  'disputed',
];

/** Terminal states: once here, only a dispute/completion annotation may follow. */
export const BOOKING_TERMINAL_STATUSES: readonly BookingStatus[] = [
  'completed',
  'expired',
  'payment_failed',
  'cancelled_by_customer',
  'cancelled_by_seller',
  'no_show',
];

export const BOOKING_TRANSITIONS: TransitionMap<BookingStatus> = {
  draft: ['held', 'pending_payment', 'cancelled_by_customer'],
  held: ['pending_payment', 'confirmed', 'expired', 'payment_failed', 'cancelled_by_customer', 'cancelled_by_seller'],
  pending_payment: ['confirmed', 'expired', 'payment_failed', 'cancelled_by_customer', 'cancelled_by_seller'],
  confirmed: ['in_progress', 'completed', 'no_show', 'cancelled_by_customer', 'cancelled_by_seller', 'disputed'],
  in_progress: ['completed', 'disputed'],
  completed: ['disputed'],
  expired: [],
  payment_failed: [],
  cancelled_by_customer: [],
  cancelled_by_seller: [],
  no_show: [],
  disputed: ['completed', 'cancelled_by_customer', 'cancelled_by_seller'],
};

export type BookingEventType =
  | 'booking_created'
  | 'hold_placed'
  | 'payment_intent_created'
  | 'payment_succeeded'
  | 'payment_failed'
  | 'confirmed'
  | 'hold_expired'
  | 'cancelled'
  | 'checked_in'
  | 'completed'
  | 'no_show'
  | 'disputed';

export interface BookingEvent {
  readonly type: BookingEventType;
  readonly from: BookingStatus | null;
  readonly to: BookingStatus;
  readonly actorId: string;
  readonly at: Date;
  readonly reason?: string;
}

export function transitionBooking(
  current: BookingStatus,
  to: BookingStatus,
  actorId: string,
  reason?: string,
  at: Date = new Date(),
): BookingEvent {
  assertTransition('booking', BOOKING_TRANSITIONS, current, to);
  const eventType: BookingEventType =
    to === 'expired'
      ? 'hold_expired'
      : to === 'payment_failed'
        ? 'payment_failed'
        : to === 'confirmed'
          ? 'confirmed'
          : to === 'in_progress'
            ? 'checked_in'
            : to === 'completed'
              ? 'completed'
              : to === 'no_show'
                ? 'no_show'
                : to === 'disputed'
                  ? 'disputed'
                  : to.startsWith('cancelled')
                    ? 'cancelled'
                    : 'hold_placed';
  return Object.freeze({
    type: eventType,
    from: current,
    to,
    actorId,
    at,
    ...(reason !== undefined ? { reason } : {}),
  });
}

// ---------------------------------------------------------------------------
// Listing lifecycle (SPEC §6.3 LST-001/LST-003)
// ---------------------------------------------------------------------------

export type ListingStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'published'
  | 'paused'
  | 'rejected'
  | 'expired'
  | 'sold'
  | 'rented'
  | 'archived'
  | 'moderation_hold';

export const LISTING_PUBLIC_STATUSES: readonly ListingStatus[] = ['published'];
export const LISTING_BOOKABLE_STATUSES: readonly ListingStatus[] = ['published'];

export const LISTING_TRANSITIONS: TransitionMap<ListingStatus> = {
  draft: ['submitted', 'archived'],
  submitted: ['under_review', 'draft', 'archived'],
  under_review: ['published', 'rejected', 'draft'],
  published: ['paused', 'expired', 'sold', 'rented', 'moderation_hold', 'archived'],
  paused: ['published', 'archived', 'expired'],
  rejected: ['draft', 'archived'],
  expired: ['archived', 'draft'],
  sold: ['archived'],
  rented: ['archived'],
  archived: [],
  moderation_hold: ['published', 'paused', 'rejected', 'archived'],
};

// ---------------------------------------------------------------------------
// Deal lifecycle (SPEC §6.6 DEAL-005). A deal never implies legal transfer
// or cleared funds (DEAL-006) — states are negotiation records only.
// ---------------------------------------------------------------------------

export type DealStatus =
  | 'negotiating'
  | 'accepted'
  | 'due_diligence'
  | 'agreement_preparation'
  | 'reported_completed'
  | 'cancelled'
  | 'disputed';

export const DEAL_TRANSITIONS: TransitionMap<DealStatus> = {
  negotiating: ['accepted', 'cancelled', 'disputed'],
  accepted: ['due_diligence', 'agreement_preparation', 'cancelled', 'disputed'],
  due_diligence: ['agreement_preparation', 'cancelled', 'disputed'],
  agreement_preparation: ['reported_completed', 'cancelled', 'disputed'],
  reported_completed: ['disputed'],
  cancelled: [],
  disputed: ['cancelled', 'reported_completed'],
};

// ---------------------------------------------------------------------------
// Payment intent lifecycle (SPEC §6.8). Client-side success can never confirm
// payment (PAY-005) — only verified provider events drive these transitions.
// ---------------------------------------------------------------------------

export type PaymentIntentStatus =
  | 'requires_payment_method'
  | 'processing'
  | 'requires_action'
  | 'captured'
  | 'failed'
  | 'cancelled'
  | 'partially_refunded'
  | 'refunded';

export const PAYMENT_INTENT_TRANSITIONS: TransitionMap<PaymentIntentStatus> = {
  requires_payment_method: ['processing', 'cancelled'],
  processing: ['requires_action', 'captured', 'failed', 'cancelled'],
  requires_action: ['processing', 'captured', 'failed', 'cancelled'],
  captured: ['partially_refunded', 'refunded'],
  failed: ['processing'],
  cancelled: [],
  partially_refunded: ['refunded', 'partially_refunded'],
  refunded: [],
};

export type RefundStatus = 'requested' | 'processing' | 'succeeded' | 'failed' | 'cancelled';

export const REFUND_TRANSITIONS: TransitionMap<RefundStatus> = {
  requested: ['processing', 'cancelled'],
  processing: ['succeeded', 'failed'],
  failed: ['requested'],
  succeeded: [],
  cancelled: [],
};

// ---------------------------------------------------------------------------
// Enquiry / viewing (SPEC §6.5)
// ---------------------------------------------------------------------------

export type EnquiryStatus =
  | 'new'
  | 'awaiting_seller'
  | 'responded'
  | 'viewing_scheduled'
  | 'negotiating'
  | 'deal_accepted'
  | 'closed_won'
  | 'closed_lost'
  | 'spam';

export const ENQUIRY_TRANSITIONS: TransitionMap<EnquiryStatus> = {
  new: ['awaiting_seller', 'responded', 'viewing_scheduled', 'spam', 'closed_lost'],
  awaiting_seller: ['responded', 'viewing_scheduled', 'negotiating', 'closed_lost', 'spam'],
  responded: ['viewing_scheduled', 'negotiating', 'closed_lost'],
  viewing_scheduled: ['responded', 'negotiating', 'closed_lost'],
  negotiating: ['deal_accepted', 'closed_lost'],
  deal_accepted: ['closed_won'],
  closed_won: [],
  closed_lost: [],
  spam: [],
};

export type ViewingStatus = 'proposed' | 'confirmed' | 'rescheduled' | 'cancelled' | 'completed' | 'no_show';

export const VIEWING_TRANSITIONS: TransitionMap<ViewingStatus> = {
  proposed: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'no_show', 'rescheduled', 'cancelled'],
  rescheduled: ['confirmed', 'cancelled'],
  completed: [],
  cancelled: [],
  no_show: [],
};
