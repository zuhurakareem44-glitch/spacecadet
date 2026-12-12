import { Body, Controller, Delete, Get, Param, Patch, Post, Inject, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { parseBody } from '../common/validation.js';
import { Public } from '../common/public.decorator.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { ListingsService } from './listings.service.js';

const createListingSchema = z.object({
  assetId: z.string().uuid(),
  representedPartyId: z.string().uuid(),
  categorySlug: z.string().min(1),
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional(),
  locale: z.string().optional(),
  countryCode: z.string().length(2).optional(),
});

const createOfferSchema = z.object({
  transactionMode: z.enum(['managed_booking', 'enquiry_only', 'offer_and_deal', 'external_transaction']),
  amountMinor: z.string().regex(/^\d+$/, 'amountMinor must be a non-negative integer string'),
  currency: z.string().length(3),
  priceUnit: z.enum(['per_night', 'per_week', 'per_month', 'per_day', 'per_hour', 'per_acre', 'per_sqm', 'total']),
  feesMinor: z.string().regex(/^\d+$/).optional(),
  depositMinor: z.string().regex(/^\d+$/).optional(),
  minDurationDays: z.number().int().positive().optional(),
  maxDurationDays: z.number().int().positive().optional(),
  cancellationPolicyVersion: z.string().optional(),
  negotiationEnabled: z.boolean().optional(),
});

const priceSchema = z.object({
  amountMinor: z.string().regex(/^\d+$/),
  reason: z.string().max(500).optional(),
});

const holdSchema = z.object({ reasonCode: z.string().min(1).max(100) }).optional();

const reportSchema = z.object({
  reason: z.string().min(1).max(200),
  details: z.string().max(2000).optional(),
});

const mediaIntentSchema = z.object({
  contentType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
});

const mediaCompleteSchema = z.object({
  checksumSha256: z.string().optional(),
  sizeBytes: z.number().int().positive().optional(),
});

@ApiTags('listings')
@Controller('listings')
export class ListingsController {
  constructor(@Inject(ListingsService) private readonly listings: ListingsService) {}

  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a draft listing (LST-001)' })
  create(@CurrentPrincipal() principal: Principal, @Body() body: unknown) {
    return this.listings.createListing(principal, parseBody(createListingSchema, body));
  }

  // NOTE: literal "mine/*" routes are declared BEFORE ":id" so Nest doesn't
  // capture them as a listing id.
  @Get('mine/saved')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Saved listings for the signed-in user' })
  saved(@CurrentPrincipal() principal: Principal) {
    return this.listings.listSaved(principal);
  }

  @Get('mine/recently-viewed')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Recently viewed listings' })
  recent(@CurrentPrincipal() principal: Principal) {
    return this.listings.listRecentViews(principal);
  }

  @Get('mine/stats')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Seller dashboard aggregates for my organizations' })
  stats(@CurrentPrincipal() principal: Principal) {
    return this.listings.sellerStats(principal);
  }

  @Get('mine/listings')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'My listings across my organizations (all statuses)' })
  mineListings(@CurrentPrincipal() principal: Principal) {
    return this.listings.listMine(principal);
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Listing detail — full for published/owners; restricted tombstone otherwise' })
  get(@Param('id') id: string, @Req() req: Request & { principal?: Principal }) {
    return this.listings.getListingBySlugOrId(id, req.principal);
  }

  @Post(':id/view')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Record a listing view (feeds recently-viewed)' })
  recordView(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.listings.recordView(principal, id).then(() => ({ ok: true }));
  }

  @Post(':id/report')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Report a listing for moderation review' })
  report(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.listings.reportListing(principal, id, parseBody(reportSchema, body));
  }

  @Get(':idOrSlug/related')
  @Public()
  @ApiOperation({ summary: 'Related published listings (same category; accepts UUID or slug)' })
  related(@Param('idOrSlug') idOrSlug: string) {
    return this.listings.relatedListings(idOrSlug);
  }

  @Post(':id/media-intents')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Issue a single-object upload intent (§9.2 quarantine flow)' })
  mediaIntent(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.listings.createMediaIntent(principal, id, parseBody(mediaIntentSchema, body));
  }

  @Post('media/:mediaId/complete')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Complete an upload → quarantined for worker validation' })
  mediaComplete(
    @CurrentPrincipal() principal: Principal,
    @Param('mediaId') mediaId: string,
    @Body() body: unknown,
  ) {
    return this.listings.completeMedia(principal, mediaId, parseBody(mediaCompleteSchema, body ?? {}));
  }

  @Post(':id/offers')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Add a commercial offer to a listing' })
  addOffer(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.listings.addOffer(principal, id, parseBody(createOfferSchema, body));
  }

  @Get(':id/offers')
  @ApiOperation({ summary: 'List offers for a listing' })
  offers(@Param('id') id: string) {
    return this.listings.listOffersForListing(id);
  }

  @Patch('offers/:offerId/price')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Edit offer price (versioned + audited, LST-008)' })
  updatePrice(
    @CurrentPrincipal() principal: Principal,
    @Param('offerId') offerId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(priceSchema, body);
    return this.listings.updateOfferPrice(principal, offerId, input.amountMinor, input.reason);
  }

  @Post(':id/submit')
  @ApiBearerAuth()
  submit(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.listings.submit(principal, id);
  }

  @Post(':id/publish')
  @ApiBearerAuth()
  publish(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.listings.publish(principal, id);
  }

  @Post(':id/pause')
  @ApiBearerAuth()
  pause(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.listings.pause(principal, id);
  }

  @Post(':id/moderation-hold')
  @ApiBearerAuth()
  moderationHold(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(holdSchema, body ?? { reasonCode: 'moderation_review' });
    return this.listings.moderationHold(principal, id, input?.reasonCode ?? 'moderation_review');
  }

  @Post(':id/save')
  @ApiBearerAuth()
  save(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.listings.saveListing(principal, id);
  }

  @Delete(':id/save')
  @ApiBearerAuth()
  unsave(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.listings.unsaveListing(principal, id);
  }
}
