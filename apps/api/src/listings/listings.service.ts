/**
 * Listing lifecycle (SPEC §6.3 LST-001…012).
 * draft → submitted → under_review → published (+ paused/rejected/moderation_hold).
 * Publication requires: explicit represented party, at least one active offer,
 * and media checks where configured. Price edits are versioned + audited
 * (LST-008). Hidden (moderation_hold) listings cannot be booked (case 8).
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, desc, eq, inArray } from 'drizzle-orm';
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
import { pickCoverUrl, resolveMediaUrl } from '../common/media.js';
import { AuditService } from '../audit/audit.service.js';
import { AuthorizationService } from '../auth/authorization.service.js';
import { AuthService } from '../auth/auth.service.js';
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
    private readonly auth: AuthService,
  ) {}

  /**
   * Seller-approval gate: accounts that signed up as sellers must be
   * approved by platform staff before going public. Draft creation stays
   * allowed (they can prepare), but publish is blocked until approval.
   * Customer-kind accounts (and OIDC principals with no dev record) are
   * unaffected — staff can always publish.
   */
  private assertSellerApproved(principal: Principal): void {
    if (principal.staffRoles.length > 0) return;
    if (!principal.devAdapter) return;
    if (!this.auth.canSell(principal.userId)) {
      throw errors.forbidden(
        'Your seller application is awaiting approval. You can prepare drafts, but listings cannot be published until a SpaceCadet administrator approves your seller account.',
      );
    }
  }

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
    // Submit lands the listing in the admin review queue: submitted →
    // under_review happens immediately so it is visible to staff at once
    // (OPS listing-reviews) instead of sitting in an unmonitored state.
    // The seller cannot publish from under_review (state machine requires
    // staff approval via publish(), which is staff-gated below).
    const submitted = await this.transition(principal, listing, 'submitted');
    return this.transition(principal, { ...listing, status: 'submitted' }, 'under_review');
  }

  /**
   * Admin review queue: every listing awaiting a staff decision
   * (submitted / under_review), oldest first so nothing ages unseen.
   * Staff-gated — this is the queue the ops workspace polls.
   */
  async listPendingReviews() {
    const rows = await this.db
      .select()
      .from(listings)
      .where(inArray(listings.status, ['submitted', 'under_review'] as ListingStatus[]))
      .orderBy(listings.createdAt);
    const detailed = await Promise.all(rows.map((r) => this.getListing(r.id).catch(() => null)));
    return detailed
      .filter(Boolean)
      .map((l) => ({
        id: l!.id,
        slug: l!.slug,
        title: l!.title,
        categorySlug: l!.categorySlug,
        status: l!.status,
        countryCode: l!.countryCode,
        createdAt: l!.createdAt,
        submittedAt: l!.updatedAt,
      }));
  }

  /**
   * Staff approval: publish a listing that is awaiting review. Bypasses the
   * seller-approval gate (staff are approving the listing itself) but keeps
   * the state machine honest via transition().
   */
  async staffPublish(principal: Principal, listingId: string) {
    this.authorization.requireStaffPermission(principal, 'listing.publish', {
      resourceKind: 'listing',
      resourceId: listingId,
    });
    const listing = await this.mustGetListing(listingId);
    const updated = await this.transition(principal, listing, 'published');
    await this.db
      .update(listings)
      .set({ publishedAt: new Date(), lastConfirmedAt: new Date() })
      .where(eq(listings.id, listingId));
    return updated;
  }

  /**
   * Staff rejection: send an awaiting-review listing back to draft with a
   * recorded reason so the seller can fix and resubmit.
   */
  async staffReject(principal: Principal, listingId: string, reasonCode: string) {
    this.authorization.requireStaffPermission(principal, 'listing.publish', {
      resourceKind: 'listing',
      resourceId: listingId,
    });
    const listing = await this.mustGetListing(listingId);
    return this.transition(principal, listing, 'draft', reasonCode);
  }

  async publish(principal: Principal, listingId: string) {
    const listing = await this.mustGetListing(listingId);
    const isStaff = principal.staffRoles.includes('moderator') || principal.staffRoles.includes('platform_administrator');
    if (!isStaff) {
      // A listing in the admin review queue (submitted/under_review) can
      // only leave it through staff approval — the seller publishing it
      // directly would bypass moderation entirely.
      if (listing.status === 'submitted' || listing.status === 'under_review') {
        throw errors.forbidden(
          'This listing is awaiting admin approval. A SpaceCadet administrator will review and publish it — you will see it as Published once approved.',
        );
      }
      this.authorization.requireOrganizationPermission(principal, listing.representedPartyId, 'listing.publish', {
        resourceKind: 'listing',
        resourceId: listingId,
      });
    }
    this.assertSellerApproved(principal);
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

  /**
   * Public detail read (Directive §9): strangers only ever see PUBLISHED
   * listings in full. Non-published records return a minimal tombstone
   * (id + status) so pages can render an honest "unavailable" state without
   * leaking drafts, rejected content, or moderation details. Owners/staff
   * may pass their principal to see their own listing in full.
   */
  async getListingBySlugOrId(idOrSlug: string, principal?: Principal) {
    const byId = await this.db.select().from(listings).where(eq(listings.id, idOrSlug)).catch(() => []);
    const rows = byId.length > 0 ? byId : await this.db.select().from(listings).where(eq(listings.slug, idOrSlug));
    const found = rows[0];
    if (!found) throw errors.notFound('Listing');
    const full = await this.getListing(found.id);
    const canSeeFull =
      found.status === 'published' ||
      (principal !== undefined &&
        (principal.memberships.some((m) => m.partyId === found.representedPartyId && m.status === 'active') ||
          principal.staffRoles.length > 0 ||
          principal.userId === found.createdByUserId));
    if (!canSeeFull) {
      return {
        id: found.id,
        slug: found.slug,
        status: found.status,
        title: 'Listing unavailable',
        description: '',
        categorySlug: found.categorySlug,
        countryCode: found.countryCode,
        locale: found.locale,
        publishedAt: found.publishedAt,
        offers: [],
        media: [],
        asset: null,
        restricted: true,
      };
    }
    return full;
  }

  /** Record a view for signed-in users (recently-viewed, Directive §3.3). */
  async recordView(principal: Principal, listingId: string): Promise<void> {
    const { listingViews } = await import('@spacecadet/database');
    const existing = await this.db
      .select()
      .from(listingViews)
      .where(and(eq(listingViews.userId, principal.userId), eq(listingViews.listingId, listingId)));
    if (existing.length > 0) {
      await this.db.update(listingViews).set({ lastViewedAt: new Date() }).where(eq(listingViews.id, existing[0]!.id));
    } else {
      await this.db.insert(listingViews).values({ userId: principal.userId, listingId });
    }
  }

  async listRecentViews(principal: Principal, limit = 12) {
    const { listingViews } = await import('@spacecadet/database');
    const rows = await this.db
      .select()
      .from(listingViews)
      .where(eq(listingViews.userId, principal.userId))
      .orderBy(desc(listingViews.lastViewedAt))
      .limit(limit);
    const detailed = [];
    for (const row of rows) {
      const listing = await this.getListingBySlugOrId(row.listingId, principal).catch(() => null);
      if (listing) detailed.push({ ...listing, lastViewedAt: row.lastViewedAt });
    }
    return detailed;
  }

  /**
   * Resolve a listing by UUID or human slug. Clients (web detail pages,
   * mobile deep links) address listings by slug everywhere — `related`
   * must accept the same identifier or every slug-addressed caller 404s.
   * Returns null instead of throwing so callers can choose 404 vs empty.
   */
  private async findListingRow(idOrSlug: string) {
    const rows = await this.db
      .select()
      .from(listings)
      .where(eq(listings.id, idOrSlug))
      .catch(() => [] as Array<typeof listings.$inferSelect>);
    if (rows[0]) return rows[0];
    const bySlug = await this.db.select().from(listings).where(eq(listings.slug, idOrSlug));
    return bySlug[0] ?? null;
  }

  /** Related listings: same category, published, excluding self (§3.3).
   * Accepts UUID or slug (the web/mobile detail routes are slug-addressed);
   * unknown identifiers return an empty list — never a 404/500 — so a
   * stale deep link degrades to "no recommendations" instead of an error. */
  async relatedListings(idOrSlug: string, limit = 4) {
    const self = await this.findListingRow(idOrSlug);
    if (!self) return [];
    const rows = await this.db
      .select()
      .from(listings)
      .where(and(eq(listings.status, 'published'), eq(listings.categorySlug, self.categorySlug)))
      .limit(12);
    const others = rows.filter((r) => r.id !== self.id).slice(0, limit);
    const detailed = await Promise.all(others.map((r) => this.getListing(r.id).catch(() => null)));
    return detailed.filter((d): d is NonNullable<typeof d> => d !== null);
  }

  /** File a report against a listing (Directive §5 — complaints pipeline). */
  async reportListing(principal: Principal, listingId: string, input: { reason: string; details?: string }) {
    await this.mustGetListing(listingId);
    const { listingReports } = await import('@spacecadet/database');
    const id = randomUUID();
    await this.db.insert(listingReports).values({
      id,
      listingId,
      reporterUserId: principal.userId,
      reason: input.reason,
      details: input.details ?? null,
      status: 'open',
    });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'listing.reported',
      resourceKind: 'listing',
      resourceId: listingId,
      after: { reason: input.reason },
    });
    return { id, listingId, status: 'open' };
  }

  /**
   * Upload intent (SPEC §9.2): server-issued, single-object, short-lived.
   * The client then uploads directly to R2 with the returned key; completion
   * is verified server-side and the object enters quarantine. Private
   * evidence NEVER flows through this path (§9.1 separation).
   */
  async createMediaIntent(
    principal: Principal,
    listingId: string,
    input: { contentType: string; sizeBytes: number },
  ) {
    const listing = await this.mustGetListing(listingId);
    this.authorization.requireOrganizationPermission(principal, listing.representedPartyId, 'listing.edit', {
      resourceKind: 'listing',
      resourceId: listingId,
    });
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
    if (!allowed.includes(input.contentType)) {
      throw errors.validation(`Unsupported image type ${input.contentType}. Use JPEG, PNG, WebP or AVIF.`);
    }
    const MAX_BYTES = 15 * 1024 * 1024;
    if (input.sizeBytes > MAX_BYTES) {
      throw errors.validation('Image exceeds the 15MB upload limit');
    }
    const id = randomUUID();
    const ext = input.contentType.split('/')[1] ?? 'jpg';
    const objectKey = `listings/${listingId}/uploads/${id}.${ext}`;
    await this.db.insert(listingMedia).values({
      id,
      listingId,
      objectKey,
      mediaType: 'image',
      moderationState: 'pending_processing',
      processingState: 'intent_pending',
      uploadedByUserId: principal.userId,
      declaredContentType: input.contentType,
      declaredSizeBytes: input.sizeBytes,
    });
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'media.intent_created',
      resourceKind: 'listing_media',
      resourceId: id,
      after: { contentType: input.contentType, sizeBytes: input.sizeBytes },
    });
    return {
      mediaId: id,
      objectKey,
      uploadUrl: null, // presigned URL issued by the storage adapter (ADR-009)
      expiresInSeconds: 600,
      instructions: 'Upload the image directly to storage under this exact objectKey, then call POST /media/:id/complete.',
    };
  }

  async completeMedia(principal: Principal, mediaId: string, input: { checksumSha256?: string; sizeBytes?: number }) {
    const rows = await this.db.select().from(listingMedia).where(eq(listingMedia.id, mediaId));
    const media = rows[0];
    if (!media) throw errors.notFound('Media');
    if (media.uploadedByUserId !== principal.userId) {
      throw errors.forbidden('Only the uploader can complete this upload');
    }
    await this.db
      .update(listingMedia)
      .set({
        processingState: 'quarantined', // worker validates signature/scan before approval (§9.2)
        ...(input.checksumSha256 ? { checksumSha256: input.checksumSha256 } : {}),
      })
      .where(eq(listingMedia.id, mediaId));
    void this.audit.record({
      actorUserId: principal.userId,
      action: 'media.completed',
      resourceKind: 'listing_media',
      resourceId: mediaId,
    });
    return { mediaId, processingState: 'quarantined' };
  }

  /** All listings (any status) represented by the principal's organizations. */
  async listMine(principal: Principal) {
    const partyIds = principal.memberships.filter((m) => m.status === 'active').map((m) => m.partyId);
    if (partyIds.length === 0) return [];
    const rows = await this.db
      .select()
      .from(listings)
      .where(inArray(listings.representedPartyId, partyIds))
      .orderBy(desc(listings.createdAt));
    const detailed = await Promise.all(rows.map((r) => this.getListing(r.id)));
    return detailed;
  }

  /** Seller dashboard aggregates (Directive §4.4) — own party only. */
  async sellerStats(principal: Principal) {
    const partyIds = principal.memberships.filter((m) => m.status === 'active').map((m) => m.partyId);
    if (partyIds.length === 0) return { listingsByStatus: {}, totalListings: 0 };
    const rows = await this.db
      .select()
      .from(listings)
      .where(inArray(listings.representedPartyId, partyIds));
    const byStatus: Record<string, number> = {};
    for (const r of rows) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    const { bookings: bookingsTable, enquiries: enquiriesTable } = await import('@spacecadet/database');
    const myBookings = await this.db.select().from(bookingsTable).where(inArray(bookingsTable.sellerPartyId, partyIds));
    const myEnquiries = await this.db.select().from(enquiriesTable).where(inArray(enquiriesTable.assignedPartyId, partyIds));
    return {
      totalListings: rows.length,
      listingsByStatus: byStatus,
      activeBookings: myBookings.filter((b) => ['held', 'pending_payment', 'confirmed', 'in_progress'].includes(b.status)).length,
      completedBookings: myBookings.filter((b) => b.status === 'completed').length,
      openEnquiries: myEnquiries.filter((e) => !['closed_won', 'closed_lost', 'spam'].includes(e.status)).length,
    };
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
    const seller = await this.resolveSellerSummary(listing.representedPartyId).catch(() => null);
    return {
      ...listing,
      title: content[0]?.title ?? '',
      description: content[0]?.description ?? '',
      offers: offers.map(serializeOffer),
      // Absolute, loadable poster URL on EVERY listing payload (detail,
      // related, saved, mine) — clients must never resolve a web-relative
      // key against the API origin, where /catalogue/* 404s.
      coverObjectKey: pickCoverUrl(media),
      media: media.map((m) => ({ ...m, url: resolveMediaUrl(m.objectKey) })),
      asset,
      seller,
    };
  }

  /**
   * Public seller summary for the listing page: the represented party's
   * display name, whether it is an individual or an organization, and its
   * country. No contact details or membership internals are exposed here;
   * contact sharing stays consent-gated through enquiries.
   */
  private async resolveSellerSummary(partyId: string) {
    const { parties } = await import('@spacecadet/database');
    const rows = await this.db.select().from(parties).where(eq(parties.id, partyId));
    const party = rows[0];
    if (!party) return null;
    return {
      id: party.id,
      kind: party.kind,
      displayName: party.displayName,
      countryCode: party.countryCode,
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
