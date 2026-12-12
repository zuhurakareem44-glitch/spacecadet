/**
 * Operations workspace APIs (SPEC §6.12 OPS-001…010, §18.5).
 * Every route is staff-permission gated and audited. No impersonation in v1
 * (OPS-010 prefers read-only support views).
 */
import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { and, desc, eq, ilike } from 'drizzle-orm';
import { z } from 'zod';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  auditLogs,
  bookings,
  enquiries,
  listings,
  paymentIntents,
  providerEvents,
  users,
  verificationCases,
} from '@spacecadet/database';
import { pageParams } from '../common/http.js';
import { parseBody } from '../common/validation.js';
import { AuthorizationService } from '../auth/authorization.service.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { PaymentsService } from '../payments/payments.service.js';
import { ListingsService } from '../listings/listings.service.js';
import { Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';

const holdSchema = z.object({ reasonCode: z.string().min(1).max(100) }).optional();

@ApiTags('operations')
@ApiBearerAuth()
@Controller('ops')
export class OpsController {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    @Inject(AuthorizationService) private readonly authorization: AuthorizationService,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
    @Inject(ListingsService) private readonly listingsService: ListingsService,
  ) {}

  @Get('audit-logs')
  async auditLogs(
    @CurrentPrincipal() principal: Principal,
    @Query() query: Record<string, string>,
  ) {
    this.authorization.requireStaffPermission(principal, 'audit.view', { resourceKind: 'audit_logs' });
    const { limit, offset } = pageParams(query);
    const rows = await this.db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit)
      .offset(offset);
    return { items: rows, meta: { limit, offset } };
  }

  @Get('users')
  async searchUsers(
    @CurrentPrincipal() principal: Principal,
    @Query() query: Record<string, string>,
  ) {
    this.authorization.requireStaffPermission(principal, 'support.manage', { resourceKind: 'users' });
    const term = query['q'];
    const rows = term
      ? await this.db.select().from(users).where(ilike(users.email, `%${term}%`)).limit(50)
      : await this.db.select().from(users).limit(50);
    return rows.map((u) => ({ id: u.id, email: u.email, status: u.status }));
  }

  @Get('listings')
  async listingsQueue(
    @CurrentPrincipal() principal: Principal,
    @Query() query: Record<string, string>,
  ) {
    this.authorization.requireStaffPermission(principal, 'moderation.review', { resourceKind: 'listings' });
    const status = query['status'];
    const rows = await this.db.select().from(listings).orderBy(desc(listings.createdAt)).limit(100);
    return status ? rows.filter((r) => r.status === status) : rows;
  }

  /**
   * Admin review queue: submitted/under_review listings awaiting approval.
   * Before this existed, submitted listings reached no admin surface — the
   * ops workspace only received raw rows with no approve action, so new
   * listings never got published.
   */
  @Get('listing-reviews')
  async listingReviews(@CurrentPrincipal() principal: Principal) {
    this.authorization.requireStaffPermission(principal, 'moderation.review', { resourceKind: 'listing_reviews' });
    return this.listingsService.listPendingReviews();
  }

  @Post('listings/:id/publish')
  async publishListing(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
  ) {
    this.authorization.requireStaffPermission(principal, 'listing.publish', {
      resourceKind: 'listing',
      resourceId: id,
    });
    return this.listingsService.staffPublish(principal, id);
  }

  @Post('listings/:id/reject')
  async rejectListing(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.authorization.requireStaffPermission(principal, 'listing.publish', {
      resourceKind: 'listing',
      resourceId: id,
    });
    const input = parseBody(
      z.object({ reasonCode: z.string().min(1).max(200).optional() }),
      body ?? {},
    );
    return this.listingsService.staffReject(principal, id, input.reasonCode ?? 'admin_review_rejected');
  }

  @Post('listings/:id/moderation-hold')
  async moderationHold(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.authorization.requireStaffPermission(principal, 'listing.moderate', {
      resourceKind: 'listing',
      resourceId: id,
    });
    const input = parseBody(holdSchema, body ?? {});
    void input;
    const rows = await this.db.select().from(listings).where(eq(listings.id, id));
    const listing = rows[0];
    if (!listing) return { error: 'Listing not found' };
    await this.db.update(listings).set({ status: 'moderation_hold' }).where(eq(listings.id, id));
    return { id, status: 'moderation_hold' };
  }

  @Get('verification-cases')
  async verificationQueue(@CurrentPrincipal() principal: Principal) {
    this.authorization.requireStaffPermission(principal, 'verification.review', {
      resourceKind: 'verification_cases',
    });
    return this.db.select().from(verificationCases).orderBy(desc(verificationCases.createdAt)).limit(100);
  }

  @Get('payments')
  async paymentsQueue(@CurrentPrincipal() principal: Principal) {
    this.authorization.requireStaffPermission(principal, 'finance.view', { resourceKind: 'payments' });
    const intents = await this.db.select().from(paymentIntents).orderBy(desc(paymentIntents.createdAt)).limit(100);
    return intents.map((i) => ({
      id: i.id,
      amountMinor: i.amountMinor.toString(),
      currency: i.currency,
      status: i.status,
    }));
  }

  @Get('provider-events')
  async providerEventsQueue(@CurrentPrincipal() principal: Principal) {
    this.authorization.requireStaffPermission(principal, 'payment.reconcile', {
      resourceKind: 'provider_events',
    });
    return this.db.select().from(providerEvents).orderBy(desc(providerEvents.receivedAt)).limit(100);
  }

  @Get('journal')
  async journal(@CurrentPrincipal() principal: Principal) {
    this.authorization.requireStaffPermission(principal, 'finance.view', { resourceKind: 'journal' });
    return this.payments.listJournalEntries(100);
  }

  @Get('bookings')
  async bookingLookup(
    @CurrentPrincipal() principal: Principal,
    @Query() query: Record<string, string>,
  ) {
    this.authorization.requireStaffPermission(principal, 'support.manage', { resourceKind: 'bookings' });
    const rows = query['status']
      ? await this.db.select().from(bookings).where(eq(bookings.status, query['status'] as never))
      : await this.db.select().from(bookings).orderBy(desc(bookings.createdAt)).limit(100);
    return rows;
  }

  @Get('enquiries')
  async enquiryQueue(@CurrentPrincipal() principal: Principal) {
    this.authorization.requireStaffPermission(principal, 'support.manage', { resourceKind: 'enquiries' });
    return this.db.select().from(enquiries).orderBy(desc(enquiries.createdAt)).limit(100);
  }

  @Get('reports')
  async reportsQueue(@CurrentPrincipal() principal: Principal) {
    this.authorization.requireStaffPermission(principal, 'moderation.review', { resourceKind: 'listing_reports' });
    const { listingReports } = await import('@spacecadet/database');
    const rows = await this.db.select().from(listingReports).orderBy(desc(listingReports.createdAt)).limit(100);
    return rows.map((r) => ({ ...r, createdAt: r.createdAt }));
  }

  @Post('reports/:id/action')
  async reportAction(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.authorization.requireStaffPermission(principal, 'moderation.review', {
      resourceKind: 'listing_report',
      resourceId: id,
    });
    const input = parseBody(
      z.object({ action: z.enum(['dismiss', 'hide_listing', 'reviewing']) }),
      body,
    );
    const { listingReports } = await import('@spacecadet/database');
    const rows = await this.db.select().from(listingReports).where(eq(listingReports.id, id));
    const report = rows[0];
    if (!report) return { error: 'Report not found' };
    const nextStatus = input.action === 'dismiss' ? 'dismissed' : input.action === 'hide_listing' ? 'actioned' : 'reviewing';
    await this.db.update(listingReports).set({ status: nextStatus }).where(eq(listingReports.id, id));
    if (input.action === 'hide_listing') {
      await this.db.update(listings).set({ status: 'moderation_hold' }).where(eq(listings.id, report.listingId));
    }
    return { id, status: nextStatus, listingId: report.listingId, action: input.action };
  }
}
