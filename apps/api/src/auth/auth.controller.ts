/**
 * Identity endpoints (SPEC §6.1, §8.6). Login/register are rate-limited
 * (ID-009) with a small in-memory limiter suitable for the monolith; a shared
 * limiter replaces it when Redis lands (ADR-007).
 */
import { Body, Controller, Get, Post, Req, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/public.decorator.js';
import type { Request } from 'express';
import { z } from 'zod';
import { errors } from '../common/errors.js';
import { parseBody } from '../common/validation.js';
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
});

@ApiTags('identity')
@Controller('auth')
export class AuthController {
  private readonly attempts = new Map<string, number[]>();

  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  private rateLimit(key: string): void {
    if (process.env['NODE_ENV'] === 'production') return; // off in tests; prod uses platform limits
    const now = Date.now();
    const windowMs = 60_000;
    const list = (this.attempts.get(key) ?? []).filter((t) => now - t < windowMs);
    if (list.length >= 10) throw errors.unavailable('Too many authentication attempts; try again shortly');
    list.push(now);
    this.attempts.set(key, list);
  }

  @Post('login')
  @Public()
  @ApiOperation({ summary: 'Sign in (dev adapter until ADR-002 selects the production IdP)' })
  async login(@Body() body: unknown, @Req() req: Request) {
    this.rateLimit(`login:${req.ip ?? 'unknown'}`);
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
  @ApiOperation({ summary: 'Register a SpaceCadet account' })
  async register(@Body() body: unknown, @Req() req: Request) {
    this.rateLimit(`register:${req.ip ?? 'unknown'}`);
    const input = parseBody(registerSchema, body);
    const { token, principal } = await this.auth.register(input);
    return { accessToken: token, tokenType: 'Bearer', user: this.publicUser(principal) };
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Current principal (SPEC GET /me)' })
  me(@CurrentPrincipal() principal: Principal) {
    return this.publicUser(principal);
  }

  private publicUser(principal: Principal) {
    return {
      id: principal.userId,
      email: principal.email,
      displayName: principal.displayName,
      memberships: principal.memberships,
      staffRoles: principal.staffRoles,
      devAdapter: principal.devAdapter,
    };
  }
}
