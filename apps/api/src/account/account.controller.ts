/**
 * Account & settings endpoints (SPEC §3.2, §6.1, §10.4).
 * Every route requires a principal (global AuthGuard); privilege tiers
 * are enforced inside AccountService against the domain catalogue.
 */
import { Body, Controller, Delete, Get, Param, Patch, Post, Inject, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import type { Request } from 'express';
import { parseBody } from '../common/validation.js';
import { errors } from '../common/errors.js';
import { RateLimiter } from '../common/rate-limit.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { AccountService } from './account.service.js';

const notificationPrefsSchema = z
  .object({
    emailEnquiries: z.boolean().optional(),
    emailBookingUpdates: z.boolean().optional(),
    emailDealUpdates: z.boolean().optional(),
    emailMarketing: z.boolean().optional(),
    smsAlerts: z.boolean().optional(),
    pushEnabled: z.boolean().optional(),
  })
  .strict();

const privacyPrefsSchema = z
  .object({
    showVerifiedBadges: z.boolean().optional(),
    shareSavedSignals: z.boolean().optional(),
    publicOrgDirectory: z.boolean().optional(),
  })
  .strict();

const listingPrefsSchema = z
  .object({
    defaultLocationPrecision: z.enum(['exact', 'approximate', 'hidden']).optional(),
    defaultTransactionMode: z
      .enum(['managed_booking', 'enquiry_only', 'offer_and_deal', 'external_transaction'])
      .optional(),
    autoPublishAfterReview: z.boolean().optional(),
  })
  .strict();

const accountPatchSchema = z
  .object({
    displayName: z.string().min(1).max(120).optional(),
    preferredLocale: z.enum(['en', 'sw']).optional(),
    countryCode: z.string().length(2).optional(),
    phone: z.string().max(32).optional(),
    notifications: notificationPrefsSchema.optional(),
    privacy: privacyPrefsSchema.optional(),
    listings: listingPrefsSchema.optional(),
  })
  .strict();

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
});

const deleteAccountSchema = z.object({
  password: z.string().min(1),
  confirmEmail: z.string().email(),
});

const orgSettingsSchema = z
  .object({
    enquiryAutoAssign: z.boolean().optional(),
    requirePublishApproval: z.boolean().optional(),
    businessProfile: z.record(z.unknown()).optional(),
  })
  .strict();

const platformSettingsSchema = z
  .object({
    maintenanceMode: z.boolean().optional(),
    featuredCategories: z.array(z.string()).optional(),
    announcement: z.string().max(500).nullable().optional(),
  })
  .strict();

@ApiTags('account')
@ApiBearerAuth()
@Controller('me')
export class AccountController {
  constructor(
    @Inject(AccountService) private readonly account: AccountService,
    @Inject(RateLimiter) private readonly limiter: RateLimiter,
  ) {}

  private guardPasswordAction(key: string): void {
    if (!this.limiter.allow(key, 5, 60_000)) {
      throw errors.tooManyRequests(60);
    }
  }

  @Get('settings')
  @ApiOperation({ summary: 'My categorized settings + derived account type + visible categories' })
  settings(@CurrentPrincipal() principal: Principal) {
    return this.account.getSettings(principal);
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Update personal settings (profile, notifications, privacy, listings)' })
  updateSettings(@CurrentPrincipal() principal: Principal, @Body() body: unknown) {
    const input = parseBody(accountPatchSchema, body);
    return this.account.updateSettings(principal, input);
  }

  @Post('password')
  @ApiOperation({ summary: 'Change password (dev adapter; revokes other sessions)' })
  changePassword(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    this.guardPasswordAction(`account:password:${req.ip ?? 'unknown'}:${principal.userId}`);
    const input = parseBody(passwordChangeSchema, body);
    return this.account.changePassword(principal, input);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'List my active sessions (this device flagged)' })
  sessions(@CurrentPrincipal() principal: Principal) {
    return this.account.listSessions(principal);
  }

  @Delete('sessions/:tokenId')
  @ApiOperation({ summary: 'Revoke one session by id' })
  revokeSession(
    @CurrentPrincipal() principal: Principal,
    @Param('tokenId') tokenId: string,
  ) {
    return this.account.revokeSession(principal, tokenId);
  }

  @Post('sessions/revoke-all')
  @ApiOperation({ summary: 'Sign out everywhere (revoke all sessions incl. this one)' })
  revokeAll(@CurrentPrincipal() principal: Principal) {
    return this.account.signOutEverywhere(principal);
  }

  @Get('organizations/:organizationId/settings')
  @ApiOperation({ summary: 'Organization settings (owner/admin of that organization)' })
  orgSettings(
    @CurrentPrincipal() principal: Principal,
    @Param('organizationId') organizationId: string,
  ) {
    return this.account.getOrganizationSettings(principal, organizationId);
  }

  @Patch('organizations/:organizationId/settings')
  @ApiOperation({ summary: 'Update organization settings (owner/admin only)' })
  updateOrgSettings(
    @CurrentPrincipal() principal: Principal,
    @Param('organizationId') organizationId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(orgSettingsSchema, body);
    return this.account.updateOrganizationSettings(principal, organizationId, input);
  }

  @Get('platform-settings')
  @ApiOperation({ summary: 'Platform settings (platform.admin staff permission)' })
  platformSettings(@CurrentPrincipal() principal: Principal) {
    return this.account.getPlatformSettings(principal);
  }

  @Patch('platform-settings')
  @ApiOperation({ summary: 'Update platform settings (audited, platform.admin only)' })
  updatePlatformSettings(@CurrentPrincipal() principal: Principal, @Body() body: unknown) {
    const input = parseBody(platformSettingsSchema, body);
    return this.account.updatePlatformSettings(principal, input);
  }

  @Delete()
  @ApiOperation({ summary: 'Delete my account (password + email confirmation; obligations block)' })
  deleteAccount(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    this.guardPasswordAction(`account:delete:${req.ip ?? 'unknown'}:${principal.userId}`);
    const input = parseBody(deleteAccountSchema, body);
    return this.account.deleteAccount(principal, input);
  }
}
