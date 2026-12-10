/**
 * Identity service (SPEC §6.1 ID-001…010, ADR-002 interim).
 *
 * Production IdP selection is still open (ADR-002): this service ships a
 * dev-only adapter (explicitly DISABLED when NODE_ENV=production) issuing
 * HMAC-signed bearer tokens for local development and tests. Swapping in a
 * real OIDC provider later changes only this file — authorization (the
 * permission catalogue) is provider-independent by design.
 *
 * Passwords are hashed with scrypt; tokens are short-lived; login endpoints
 * are rate-limited in the controller layer (ID-009).
 */
import { Injectable, Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { createHmac, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  normalizePhone,
  type OrganizationRole,
} from '@spacecadet/domain';
import { errors } from '../common/errors.js';
import type { Membership, Principal } from './auth.types.js';

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12h dev sessions
const DEV_SECRET_FALLBACK = 'spacecadet-dev-only-secret-change-in-production';

interface DevUserRecord {
  userId: string;
  email: string;
  displayName: string;
  passwordHash: string;
  phoneE164: string | null;
}

@Injectable()
export class AuthService {
  // In-process dev account store. Production replaces this with the IdP +
  // `users` table mapping; seeded demo accounts make local flows testable.
  private readonly devUsers = new Map<string, DevUserRecord>();
  private readonly membershipStore = new Map<string, Membership[]>();

  constructor(@Inject(DB_HANDLE) private readonly db: SpaceCadetDb) {
    this.seedDevAccounts();
  }

  devAdapterEnabled(): boolean {
    return process.env['NODE_ENV'] !== 'production' && process.env['AUTH_DEV_ADAPTER_ENABLED'] !== 'false';
  }

  private secret(): string {
    return process.env['AUTH_DEV_SECRET'] ?? DEV_SECRET_FALLBACK;
  }

  private hashPassword(password: string): string {
    const salt = randomUUID();
    const hash = scryptSync(password, salt, 32).toString('hex');
    return `${salt}:${hash}`;
  }

  private verifyPassword(password: string, stored: string): boolean {
    const [salt, expected] = stored.split(':');
    if (!salt || !expected) return false;
    const actual = scryptSync(password, salt, 32);
    const expectedBuffer = Buffer.from(expected, 'hex');
    return actual.length === expectedBuffer.length && timingSafeEqual(actual, expectedBuffer);
  }

  private seedDevAccounts(): void {
    const accounts: Array<{ email: string; password: string; name: string; phone: string; roles: Array<[string, OrganizationRole]> }> = [
      {
        email: 'zuhura@spacecadet.example',
        password: 'demo-password-123',
        name: 'Zuhura Kareem',
        phone: '+255754000001',
        roles: [],
      },
      {
        email: 'seller@spacecadet.example',
        password: 'demo-password-123',
        name: 'Demo Seller (Lakeview Stays)',
        phone: '+255754000002',
        roles: [],
      },
      {
        email: 'admin@spacecadet.example',
        password: 'demo-password-123',
        name: 'Platform Admin (dev)',
        phone: '+255754000003',
        roles: [],
      },
    ];
    for (const account of accounts) {
      const userId = randomUUID();
      this.devUsers.set(account.email, {
        userId,
        email: account.email,
        displayName: account.name,
        passwordHash: this.hashPassword(account.password),
        phoneE164: account.phone,
      });
      this.membershipStore.set(userId, []);
    }
  }

  /** Test/demo hook: attach an organization membership to a dev user. */
  grantMembership(userId: string, membership: Membership): void {
    const list = this.membershipStore.get(userId) ?? [];
    this.membershipStore.set(userId, [...list, membership]);
  }

  devUserIdByEmail(email: string): string | undefined {
    return this.devUsers.get(email)?.userId;
  }

  async login(email: string, password: string): Promise<{ token: string; principal: Principal }> {
    if (!this.devAdapterEnabled()) {
      throw errors.unavailable('Authentication provider is not configured (ADR-002 pending)');
    }
    const user = this.devUsers.get(email.toLowerCase());
    if (!user || !this.verifyPassword(password, user.passwordHash)) {
      throw new ApiError401();
    }
    // Ensure a backing `users` row exists so FK references work.
    await this.ensureUserRow(user);
    const principal = await this.principalFor(user);
    return { token: this.signToken(user.userId), principal };
  }

  async register(input: {
    email: string;
    password: string;
    displayName: string;
    phone?: string;
    countryCode?: string;
  }): Promise<{ token: string; principal: Principal }> {
    if (!this.devAdapterEnabled()) {
      throw errors.unavailable('Registration provider is not configured (ADR-002 pending)');
    }
    const email = input.email.toLowerCase();
    if (this.devUsers.has(email)) throw errors.conflict('EMAIL_TAKEN', 'An account with this email already exists');
    const phoneE164 = input.phone ? normalizePhone(input.phone, input.countryCode ?? 'TZ') : null;
    const user: DevUserRecord = {
      userId: randomUUID(),
      email,
      displayName: input.displayName,
      passwordHash: this.hashPassword(input.password),
      phoneE164,
    };
    this.devUsers.set(email, user);
    this.membershipStore.set(user.userId, []);
    await this.ensureUserRow(user);
    const principal = await this.principalFor(user);
    return { token: this.signToken(user.userId), principal };
  }

  async resolvePrincipal(token: string): Promise<Principal | null> {
    const userId = this.verifyToken(token);
    if (!userId) return null;
    const user = [...this.devUsers.values()].find((u) => u.userId === userId);
    if (!user) return null;
    return this.principalFor(user);
  }

  private async principalFor(user: DevUserRecord): Promise<Principal> {
    const memberships = this.membershipStore.get(user.userId) ?? [];
    const isAdminEmail = user.email === 'admin@spacecadet.example';
    return {
      userId: user.userId,
      email: user.email,
      displayName: user.displayName,
      memberships,
      // Dev-only: the demo admin exercises ops/finance flows locally.
      // Production staff roles come from the IdP + staff directory (ADR-002).
      staffRoles: isAdminEmail ? ['platform_administrator', 'finance_operator', 'moderator'] : [],
      devAdapter: true,
      mfaVerified: isAdminEmail ? false : true,
    };
  }

  private async ensureUserRow(user: DevUserRecord): Promise<void> {
    try {
      const { users, userProfiles } = await import('@spacecadet/database');
      const existing = await this.db.select().from(users).where(eq(users.id, user.userId));
      if (existing.length === 0) {
        await this.db.insert(users).values({
          id: user.userId,
          email: user.email,
          phoneE164: user.phoneE164,
          status: 'active',
        });
        await this.db.insert(userProfiles).values({ userId: user.userId, displayName: user.displayName });
      }
    } catch {
      // Embedded dev DBs without migrations applied yet: auth still works in-memory.
    }
  }

  private signToken(userId: string): string {
    const payload = Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() + TOKEN_TTL_MS })).toString('base64url');
    const signature = createHmac('sha256', this.secret()).update(payload).digest('base64url');
    return `${payload}.${signature}`;
  }

  private verifyToken(token: string): string | null {
    const [payload, signature] = token.split('.');
    if (!payload || !signature) return null;
    const expected = createHmac('sha256', this.secret()).update(payload).digest('base64url');
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub: string; exp: number };
      if (decoded.exp < Date.now()) return null;
      return decoded.sub;
    } catch {
      return null;
    }
  }
}

class ApiError401 extends Error {
  status = 401;
  constructor() {
    super('Invalid email or password');
  }
}
