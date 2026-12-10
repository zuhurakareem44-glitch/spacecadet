/**
 * Listing lifecycle (SPEC §6.3 LST-001…012).
 * draft → submitted → under_review → published (+ paused/rejected/moderation_hold).
 * Publication requires: explicit represented party, at least one active offer,
 * and media checks where configured. Price edits are versioned + audited
 * (LST-008). Hidden (moderation_hold) listings cannot be booked (case 8).
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, desc, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  listingContentVersions,
  listingMedia,
  listingOffers,
  listingPriceHistory,
  listingStatusEvents,
  listings,
  savedListings,
} from '@spacecadet/database';
import {
  assertTransition,
  LISTING_TRANSITIONS,
  type ListingStatus,
} from '@spacecadet/domain';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import { AuthorizationService } from '../auth/authorization.service.js';
import type { Principal } from '../auth/auth.types.js';
import { AssetsService } from '../assets/assets.service.js';

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

@Injectable()
export class ListingsService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    private readonly audit: AuditService,
    private readonly authorization: AuthorizationService,
    private readonly assets: AssetsService,
  ) {}

  async assertRepresentedPartyAccess(principal: Principal, partyId: string): Promise<void> {
    const ok = principal.memberships.some((m) => m.partyId === partyId && m.status === 'active');
    if (!ok) throw errors.forbidden('You do not represent this party');
  }

  async createListing(
    principal: Principal,
    input: {
      assetId: string;
      representedPartyId: string;
      categorySlug: string;
      title: string;
      description?: string;
      locale?: string;
      countryCode?: string;
    },
  ) {
    await this.assertRepresentedPartyAccess(principal, input.representedPartyId);
    this.authorization.requireOrganizationPermission(principal, input.representedPartyId, 'listing.create', {
      resourceKind: 'listing',
    });
    await this.assets.getAsset(input.assetId); // 404 if missing
    const listingId = randomUUID();
    const slug = `${slugify(input.title)}-${listingId.slice(0, 8)}`;
    await this.db.insert(listings).values({
      id: listingId,
      slug,
      assetId: input.assetId,
      createdByUserId: principal.userId,
      representedPartyId: input.representedPartyId,
      categorySlug: input.categorySlug,
      status: 'draft',
      countryCode: (input.countryCode ?? 'TZ').toUpperCase(),
      locale: input.locale ?? 'en',
    });
    await this.db.insert(listingContentVersions).values({
      id: randomUUID(),
      listingId,
      version: 1,
      title: input.title,
      description: input.description ?? '',
      locale: input.locale ?? 'en',
      editedByUserId: principal.userId,
    });
    await this.recordStatusEvent(principal, listingId, null, 'draft');
    return this.getListing(listingId);
  }

  async addOffer(
    principal: Principal,
    listingId: string,
    input: {
      transactionMode: 'managed_booking' | 'enquiry_only' | 'offer_and_deal' | 'external_transaction';
      amountMinor: string;
      currency: string;
      priceUnit: 'per_night' | 'per_week' | 'per_month' | 'per_day' | 'per_hour' | 'per_acre' | 'per_sqm' | 'total';
      feesMinor?: string;
      depositMinor?: string;
      minDurationDays?: number;
      maxDurationDays?: number;
      cancellationPolicyVersion?: string;
      negotiationEnabled?: boolean;
    },
  ) {
    const listing = await this.mustGetListing(listingId);
    this.authorization.requireOrganizationPermission(principal, listing.representedPartyId, 'listing.edit', {
      resourceKind: 'listing',
      resourceId: listingId,
    });
    const id = randomUUID();
    const exponent = currencyExponent(input.currency as never);
    await this.db.insert(listingOffers).values({
      id,
      listingId,
      transactionMode: input.transactionMode,
      amountMinor: BigInt(input.amountMinor),
      currency: input.currency,
      currencyExponent: exponent,
      priceUnit: input.priceUnit,
      feesMinor: input.feesMinor ? BigInt(input.feesMinor) : null,
      depositMinor: input.depositMinor ? BigInt(input.depositMinor) : null,
      minDurationDays: input.minDurationDays ?? null,
      maxDurationDays: input.maxDurationDays ?? null,
      cancellationPolicyVersion: input.cancellationPolicyVersion ?? null,
      negotiationEnabled: input.negotiationEnabled ?? false,
      isActive: true,
      version: 1,
    });
    await this.db.insert(listingPriceHistory).values({
      id: randomUUID(),
      offerId: id,
      newAmountMinor: BigInt(input.amountMinor),
      currency: input.currency,
      priceUnit: input.priceUnit,
      changedByUserId: principal.userId,
      reason: 'offer_created',
    });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'listing.offer_created',
      resourceKind: 'listing',
      resourceId: listingId,
      after: { offerId: id, amountMinor: input.amountMinor, currency: input.currency },
    });
    return this.getOffer(id);
  }

  async updateOfferPrice(
    principal: Principal,
    offerId: string,
    newAmountMinor: string,
    reason?: string,
  ) {
    const offer = await this.getOffer(offerId);
    const listing = await this.mustGetListing(offer.listingId);
    this.authorization.requireOrganizationPermission(principal, listing.representedPartyId, 'listing.edit', {
      resourceKind: 'listing',
      resourceId: listing.id,
    });
    await this.db
      .update(listingOffers)
      .set({ amountMinor: BigInt(newAmountMinor), version: offer.version + 1, updatedAt: new Date() })
      .where(eq(listingOffers.id, offerId));
    await this.db.insert(listingPriceHistory).values({
      id: randomUUID(),
      offerId,
      oldAmountMinor: BigInt(offer.amountMinor),
      newAmountMinor: BigInt(newAmountMinor),
      currency: offer.currency,
      priceUnit: offer.priceUnit,
      changedByUserId: principal.userId,
      reason: reason ?? 'price_edit',
    });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'listing.price_changed',
      resourceKind: 'offer',
      resourceId: offerId,
      before: { amountMinor: offer.amountMinor.toString() },
      after: { amountMinor: newAmountMinor },
    });
    return this.getOffer(offerId);
  }

  async submit(principal: Principal, listingId: string) {
    const listing = await this.mustGetListing(listingId);
    this.authorization.requireOrganizationPermission(principal, listing.representedPartyId, 'listing.edit', {
      resourceKind: 'listing',
      resourceId: listingId,
    });
    const offers = await this.db
      .select()
      .from(listingOffers)
      .where(and(eq(listingOffers.listingId, listingId), eq(listingOffers.isActive, true)));
    if (offers.length === 0) {
      throw errors.validation('A listing needs at least one active offer before submission');
    }
    return this.transition(principal, listing, 'submitted');
  }

  async publish(principal: Principal, listingId: string) {
    const listing = await this.mustGetListing(listingId);
    const isStaff = principal.staffRoles.includes('moderator') || principal.staffRoles.includes('platform_administrator');
    if (!isStaff) {
      this.authorization.requireOrganizationPermission(principal, listing.representedPartyId, 'listing.publish', {
        resourceKind: 'listing',
        resourceId: listingId,
      });
    }
    const updated = await this.transition(principal, listing, 'published');
    await this.db
      .update(listings)
      .set({ publishedAt: new Date(), lastConfirmedAt: new Date() })
      .where(eq(listings.id, listingId));
    return updated;
  }

  async pause(principal: Principal, listingId: string) {
    const listing = await this.mustGetListing(listingId);
    this.authorization.requireOrganizationPermission(principal, listing.representedPartyId, 'listing.edit', {
      resourceKind: 'listing',
      resourceId: listingId,
    });
    return this.transition(principal, listing, 'paused');
  }

  async archive(principal: Principal, listingId: string) {
    const listing = await this.mustGetListing(listingId);
    this.authorization.requireOrganizationPermission(principal, listing.representedPartyId, 'listing.edit', {
      resourceKind: 'listing',
      resourceId: listingId,
    });
    return this.transition(principal, listing, 'archived');
  }

  /** Moderation hold removes the listing from public availability immediately (case 8). */
  async moderationHold(principal: Principal, listingId: string, reasonCode: string) {
    this.authorization.requireStaffPermission(principal, 'listing.moderate', {
      resourceKind: 'listing',
      resourceId: listingId,
    });
    const listing = await this.mustGetListing(listingId);
    return this.transition(principal, listing, 'moderation_hold', reasonCode);
  }

  async getListingBySlugOrId(idOrSlug: string) {
    const byId = await this.db.select().from(listings).where(eq(listings.id, idOrSlug)).catch(() => []);
    const rows = byId.length > 0 ? byId : await this.db.select().from(listings).where(eq(listings.slug, idOrSlug));
    const found = rows[0];
    if (!found) throw errors.notFound('Listing');
    return this.getListing(found.id);
  }

  async getListing(listingId: string) {
    const listing = await this.mustGetListing(listingId);
    const [content, offers, media] = await Promise.all([
      this.db
        .select()
        .from(listingContentVersions)
        .where(eq(listingContentVersions.listingId, listingId))
        .orderBy(desc(listingContentVersions.version))
        .limit(1),
      this.db.select().from(listingOffers).where(eq(listingOffers.listingId, listingId)),
      this.db.select().from(listingMedia).where(eq(listingMedia.listingId, listingId)),
    ]);
    const asset = await this.assets.getAsset(listing.assetId).catch(() => null);
    return {
      ...listing,
      title: content[0]?.title ?? '',
      description: content[0]?.description ?? '',
      offers: offers.map(serializeOffer),
      media,
      asset,
    };
  }

  async getOffer(offerId: string) {
    const rows = await this.db.select().from(listingOffers).where(eq(listingOffers.id, offerId));
    const offer = rows[0];
    if (!offer) throw errors.notFound('Offer');
    return serializeOffer(offer);
  }

  async listOffersForListing(listingId: string) {
    await this.mustGetListing(listingId);
    const rows = await this.db.select().from(listingOffers).where(eq(listingOffers.listingId, listingId));
    return rows.map(serializeOffer);
  }

  async saveListing(principal: Principal, listingId: string) {
    await this.mustGetListing(listingId);
    const existing = await this.db
      .select()
      .from(savedListings)
      .where(and(eq(savedListings.userId, principal.userId), eq(savedListings.listingId, listingId)));
    if (existing.length === 0) {
      await this.db.insert(savedListings).values({ id: randomUUID(), userId: principal.userId, listingId });
    }
    return { listingId, saved: true };
  }

  async unsaveListing(principal: Principal, listingId: string) {
    await this.db
      .delete(savedListings)
      .where(and(eq(savedListings.userId, principal.userId), eq(savedListings.listingId, listingId)));
    return { listingId, saved: false };
  }

  async listSaved(principal: Principal) {
    const rows = await this.db.select().from(savedListings).where(eq(savedListings.userId, principal.userId));
    const detailed = await Promise.all(rows.map((r) => this.getListing(r.listingId).catch(() => null)));
    return detailed.filter(Boolean);
  }

  private async transition(
    principal: Principal,
    listing: typeof listings.$inferSelect,
    to: ListingStatus,
    reasonCode?: string,
  ) {
    assertTransition('listing', LISTING_TRANSITIONS, listing.status, to);
    await this.db.update(listings).set({ status: to, updatedAt: new Date() }).where(eq(listings.id, listing.id));
    await this.recordStatusEvent(principal, listing.id, listing.status, to, reasonCode);
    void this.audit.record({
      actorUserId: principal.userId,
      actorKind: principal.staffRoles.length > 0 ? 'staff' : 'user',
      action: `listing.${to}`,
      resourceKind: 'listing',
      resourceId: listing.id,
      before: { status: listing.status },
      after: { status: to },
    });
    return this.getListing(listing.id);
  }

  private async recordStatusEvent(
    principal: Principal,
    listingId: string,
    from: ListingStatus | null,
    to: ListingStatus,
    reasonCode?: string,
  ): Promise<void> {
    await this.db.insert(listingStatusEvents).values({
      id: randomUUID(),
      listingId,
      fromStatus: from,
      toStatus: to,
      actorUserId: principal.userId,
      reasonCode: reasonCode ?? null,
    });
  }

  private async mustGetListing(listingId: string) {
    const rows = await this.db.select().from(listings).where(eq(listings.id, listingId));
    const listing = rows[0];
    if (!listing) throw errors.notFound('Listing');
    return listing;
  }
}

function currencyExponent(code: string): number {
  const exponents: Record<string, number> = { TZS: 2, KES: 2, UGX: 0, RWF: 0, USD: 2, EUR: 2, GBP: 2 };
  const exponent = exponents[code.toUpperCase()];
  if (exponent === undefined) throw errors.validation(`Unsupported currency: ${code}`);
  return exponent;
}

function serializeOffer(offer: typeof listingOffers.$inferSelect) {
  return {
    ...offer,
    amountMinor: offer.amountMinor.toString(),
    feesMinor: offer.feesMinor?.toString() ?? null,
    depositMinor: offer.depositMinor?.toString() ?? null,
  };
}
