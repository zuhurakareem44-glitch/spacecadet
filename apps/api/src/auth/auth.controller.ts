/**
 * Identity endpoints (SPEC §6.1, §8.6). Login/register are rate-limited
 * (ID-009) with a small in-memory limiter suitable for the monolith; a shared
 * limiter replaces it when Redis lands (ADR-007).
 */
import { Body, Controller, Get, Param, Post, Req, Inject, Optional } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/public.decorator.js';
import type { Request } from 'express';
import { z } from 'zod';
import { errors } from '../common/errors.js';
import { parseBody } from '../common/validation.js';
import { RateLimiter } from '../common/rate-limit.js';
import { AuthService } from './auth.service.js';
import { CurrentPrincipal } from './principal.decorator.js';
import type { Principal } from './auth.types.js';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  displayName: z.string().min(1).max(120),
  phone: z.string().optional(),
  countryCode: z.string().length(2).optional(),
  /** Account type chosen at signup: customer (default) or seller. */
  accountKind: z.enum(['customer', 'seller']).optional(),
  /** Business name for seller signups (shown to the approving admin). */
  businessName: z.string().max(200).optional(),
});

const verifyEmailSchema = z.object({ token: z.string().min(1) });
const resendSchema = z.object({ email: z.string().email() });
const googleSchema = z.object({ idToken: z.string().min(1) });
const sellerDecisionSchema = z.object({ decision: z.enum(['approved', 'rejected']) });

@ApiTags('identity')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Optional() @Inject(RateLimiter) private readonly limiter?: RateLimiter,
  ) {}

  private rateLimit(key: string, limit = 10, windowMs = 60_000): void {
    // Shared limiter when wired (app.module); falls back to a no-op in
    // isolated unit tests that construct the controller without it.
    if (!this.limiter) return;
    if (!this.limiter.allow(key, limit, windowMs)) {
      throw errors.tooManyRequests(Math.ceil(windowMs / 1000));
    }
  }

  @Post('login')
  @Public()
  @ApiOperation({ summary: 'Sign in (dev adapter until ADR-002 selects the production IdP)' })
  async login(@Body() body: unknown, @Req() req: Request) {
    this.rateLimit(`auth:login:${req.ip ?? 'unknown'}`, 10, 60_000);
    const input = parseBody(loginSchema, body);
    try {
      const { token, principal } = await this.auth.login(input.email, input.password);
      return { accessToken: token, tokenType: 'Bearer', user: this.publicUser(principal) };
    } catch (error) {
      if (error instanceof Error && (error as { status?: number }).status === 401) {
        throw errors.unauthorized();
      }
      throw error;
    }
  }

  @Post('register')
  @Public()
  @ApiOperation({ summary: 'Register a SpaceCadet account (customer or seller; seller needs admin approval to publish)' })
  async register(@Body() body: unknown, @Req() req: Request) {
    this.rateLimit(`auth:register:${req.ip ?? 'unknown'}`, 5, 60_000);
    const input = parseBody(registerSchema, body);
    const { token, principal, verificationToken } = await this.auth.register(input);
    return {
      accessToken: token,
      tokenType: 'Bearer',
      user: this.publicUser(principal),
      // Dev adapter returns the token so local flows can complete without
      // an SMTP server; production emails the link instead (ADR-002).
      verificationToken: process.env['NODE_ENV'] === 'production' ? undefined : verificationToken,
      emailVerified: false,
    };
  }

  @Post('verify-email')
  @Public()
  @ApiOperation({ summary: 'Verify email address with the token from the verification email' })
  verifyEmail(@Body() body: unknown, @Req() req: Request) {
    this.rateLimit(`auth:verify:${req.ip ?? 'unknown'}`, 10, 60_000);
    const input = parseBody(verifyEmailSchema, body);
    const { email } = this.auth.verifyEmailToken(input.token);
    return { ok: true, email, emailVerified: true };
  }

  @Post('resend-verification')
  @Public()
  @ApiOperation({ summary: 'Resend the verification email (enumeration-safe)' })
  resendVerification(@Body() body: unknown, @Req() req: Request) {
    this.rateLimit(`auth:resend:${req.ip ?? 'unknown'}`, 3, 60_000);
    const input = parseBody(resendSchema, body);
    const result = this.auth.resendVerification(input.email);
    return {
      ok: true,
      // Dev adapter returns the fresh token for local testing only.
      verificationToken: process.env['NODE_ENV'] === 'production' ? undefined : result.verificationToken,
    };
  }

  @Post('google')
  @Public()
  @ApiOperation({ summary: 'Sign in with a Google ID token (Google Identity Services)' })
  async googleLogin(@Body() body: unknown, @Req() req: Request) {
    this.rateLimit(`auth:google:${req.ip ?? 'unknown'}`, 10, 60_000);
    const input = parseBody(googleSchema, body);
    const { token, principal, isNewUser } = await this.auth.loginWithGoogle(input.idToken);
    return {
      accessToken: token,
      tokenType: 'Bearer',
      user: this.publicUser(principal),
      isNewUser,
      emailVerified: true, // Google verified the address
    };
  }

  private assertPlatformAdmin(principal: Principal): void {
    if (!principal.staffRoles.includes('platform_administrator')) {
      throw errors.forbidden('Platform administrator permission required');
    }
  }

  @Get('seller-applications')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Seller applications awaiting admin decision (platform.admin)' })
  sellerApplications(@CurrentPrincipal() principal: Principal) {
    this.assertPlatformAdmin(principal);
    return this.auth.listSellerApplications();
  }

  @Post('seller-applications/:userId/decision')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Approve or reject a seller application (platform.admin)' })
  sellerDecision(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Param('userId') userId: string,
  ) {
    this.assertPlatformAdmin(principal);
    const input = parseBody(sellerDecisionSchema, body);
    return this.auth.decideSellerApplication(userId, input.decision);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Current principal (SPEC GET /me)' })
  me(@CurrentPrincipal() principal: Principal) {
    return this.publicUser(principal);
  }

  @Post('logout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke the current session (server-side, dev adapter)' })
  logout(@CurrentPrincipal() principal: Principal) {
    if (principal.tokenId) {
      this.auth.revokeDevSession(principal.userId, principal.tokenId);
    }
    return { ok: true };
  }

  private publicUser(principal: Principal) {
    const signup = this.auth.signupStateFor(principal.userId);
    return {
      id: principal.userId,
      email: principal.email,
      displayName: principal.displayName,
      memberships: principal.memberships,
      staffRoles: principal.staffRoles,
      devAdapter: principal.devAdapter,
      accountKind: signup?.accountKind ?? 'customer',
      emailVerified: signup?.emailVerified ?? principal.devAdapter === false,
      sellerStatus: signup?.sellerStatus ?? 'not_applied',
      sellerBusinessName: signup?.sellerBusinessName ?? null,
    };
  }
}
