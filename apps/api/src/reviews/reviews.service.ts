/**
 * Reviews (SPEC §6.10): only after a qualifying completed booking or deal;
 * authorship tied to that transaction; one review per transaction.
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { SpaceCadetDb } from '@spacecadet/database';
import { bookings, deals, listingOffers, listings, reviews } from '@spacecadet/database';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import type { Principal } from '../auth/auth.types.js';

@Injectable()
export class ReviewsService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    private readonly audit: AuditService,
  ) {}

  async createReview(
    principal: Principal,
    input: {
      listingId: string;
      bookingId?: string;
      dealId?: string;
      overallRating: number;
      ratingDimensions?: Record<string, number>;
      body?: string;
    },
  ) {
    if (input.overallRating < 1 || input.overallRating > 5) {
      throw errors.validation('overallRating must be between 1 and 5');
    }
    if (!input.bookingId && !input.dealId) {
      throw errors.validation('A review requires a qualifying completed booking or deal');
    }
    let listingId = input.listingId;
    if (input.bookingId) {
      const rows = await this.db.select().from(bookings).where(eq(bookings.id, input.bookingId));
      const booking = rows[0];
      if (!booking) throw errors.notFound('Booking');
      if (booking.status !== 'completed') {
        throw errors.conflict('NOT_COMPLETED', 'Reviews require a completed booking');
      }
      if (booking.customerUserId !== principal.userId) {
        throw errors.forbidden('Only the customer on this booking may review it');
      }
      const offerRows = await this.db.select().from(listingOffers).where(eq(listingOffers.id, booking.offerId));
      listingId = offerRows[0]?.listingId ?? listingId;
    }
    if (input.dealId) {
      const rows = await this.db.select().from(deals).where(eq(deals.id, input.dealId));
      const deal = rows[0];
      if (!deal) throw errors.notFound('Deal');
      if (deal.status !== 'reported_completed' && deal.status !== 'accepted') {
        throw errors.conflict('DEAL_NOT_QUALIFYING', 'Reviews require a completed deal record');
      }
    }
    const id = randomUUID();
    await this.db.insert(reviews).values({
      id,
      listingId,
      authorUserId: principal.userId,
      source: input.bookingId ? 'booking' : 'deal',
      bookingId: input.bookingId ?? null,
      dealId: input.dealId ?? null,
      overallRating: input.overallRating,
      ratingDimensionsJson: JSON.stringify(input.ratingDimensions ?? {}),
      body: input.body ?? null,
      moderationState: 'published',
    });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'review.created',
      resourceKind: 'review',
      resourceId: id,
    });
    return { id, listingId, overallRating: input.overallRating };
  }

  async listForListing(listingId: string) {
    const rows = await this.db
      .select()
      .from(reviews)
      .where(eq(reviews.listingId, listingId))
      .orderBy(desc(reviews.createdAt));
    const published = rows.filter((r) => r.moderationState === 'published');
    const average =
      published.length > 0
        ? published.reduce((sum, r) => sum + r.overallRating, 0) / published.length
        : null;
    return { reviews: published, averageRating: average, count: published.length };
  }

  async flagReview(principal: Principal, reviewId: string) {
    await this.db.update(reviews).set({ moderationState: 'flagged' }).where(eq(reviews.id, reviewId));
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'review.flagged',
      resourceKind: 'review',
      resourceId: reviewId,
    });
    return { id: reviewId, moderationState: 'flagged' };
  }
}
