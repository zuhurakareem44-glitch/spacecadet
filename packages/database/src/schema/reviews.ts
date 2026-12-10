/**
 * Reviews & reputation (SPEC §6.10): only after a qualifying completed booking
 * or deal; authorship tied to a verified transaction; category-aware rating
 * dimensions instead of one misleading universal score.
 */
import { relations } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { bookings } from './bookings.js';
import { deals } from './crm.js';
import { listings } from './listings.js';
import { users } from './identity.js';

export const reviewSourceEnum = pgEnum('review_source', ['booking', 'deal']);

export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => listings.id),
    authorUserId: uuid('author_user_id')
      .notNull()
      .references(() => users.id),
    source: reviewSourceEnum('source').notNull(),
    /** Exactly one qualifying transaction (FKs — booking OR deal). */
    bookingId: uuid('booking_id').references(() => bookings.id),
    dealId: uuid('deal_id').references(() => deals.id),
    /** Overall 1–5 plus optional category dimensions (JSON keys validated in API). */
    overallRating: integer('overall_rating').notNull(),
    ratingDimensionsJson: text('rating_dimensions_json').notNull().default('{}'),
    body: text('body'),
    /** published | flagged | removed — reported reviews go through moderation. */
    moderationState: text('moderation_state').notNull().default('published'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('reviews_listing_idx').on(table.listingId),
    unique('reviews_one_per_booking').on(table.bookingId),
    unique('reviews_one_per_deal').on(table.dealId),
    check('reviews_rating_range', sql`${table.overallRating} >= 1 AND ${table.overallRating} <= 5`),
  ],
);

export const reviewsRelations = relations(reviews, ({ one }) => ({
  listing: one(listings, { fields: [reviews.listingId], references: [listings.id] }),
  author: one(users, { fields: [reviews.authorUserId], references: [users.id] }),
  booking: one(bookings, { fields: [reviews.bookingId], references: [bookings.id] }),
  deal: one(deals, { fields: [reviews.dealId], references: [deals.id] }),
}));
