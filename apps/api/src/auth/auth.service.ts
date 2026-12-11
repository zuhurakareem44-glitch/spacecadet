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
import { parties, partyMemberships, users, userProfiles } from '@spacecadet/database';
import {
  normalizePhone,
  type OrganizationRole,
} from '@spacecadet/domain';
import { errors } from '../common/errors.js';
import { claimsShowMfa, oidcConfigFromEnv, OidcVerifier, type OidcClaims } from './oidc.js';

const GOOGLE_ISSUER = 'https://accounts.google.com';
const GOOGLE_JWKS_URI = 'https://www.googleapis.com/oauth2/v3/certs';
import type { Membership, Principal } from './auth.types.js';
import { PLATFORM_STAFF_ROLES, type PlatformStaffRole } from '@spacecadet/domain';

const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12h dev sessions
const DEV_SECRET_FALLBACK = 'spacecadet-dev-only-secret-change-in-production';

/** Self-selected account kind at signup (privilege tiers derive separately). */
export type SignupAccountKind = 'customer' | 'seller';

export interface SellerApplication {
  userId: string;
  email: string;
  displayName: string;
  businessName: string | null;
  status: 'pending' | 'approved' | 'rejected';
  appliedAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

interface VerificationTokenRecord {
  userId: string;
  email: string;
  expiresAt: number;
  kind: 'email-verify';
}

interface DevUserRecord {
  userId: string;
  email: string;
  displayName: string;
  passwordHash: string;
  phoneE164: string | null;
  /** Bumped on password change / sign-out-everywhere / deletion. */
  tokenVersion: number;
  /** Chosen at signup; sellers must additionally be admin-approved to list. */
  accountKind: SignupAccountKind;
  emailVerified: boolean;
  /** Seller approval state (only meaningful for accountKind=seller). */
  sellerStatus: 'not_applied' | 'pending' | 'approved' | 'rejected';
  sellerBusinessName: string | null;
}

export interface DevSessionInfo {
  tokenId: string;
  issuedAt: string;
  expiresAt: string;
}

@Injectable()
export class AuthService {
  // In-process dev account store. Production replaces this with the IdP +
  // `users` table mapping; seeded demo accounts make local flows testable.
  private readonly devUsers = new Map<string, DevUserRecord>();
  private readonly membershipStore = new Map<string, Membership[]>();
  /** Cache of ensured personal parties per userId (created lazily, once). */
  private readonly personalPartyByUser = new Map<string, string>();
  /** Live dev-adapter sessions: tokenId → userId. Revocation removes here. */
  private readonly devSessions = new Map<string, string>();
  /** Issuance timestamps per session id (for honest session listings). */
  private readonly devSessionIssuedAt = new Map<string, string>();
  /** Tombstoned emails (deleted accounts) — re-registration is refused. */
  private readonly deletedEmails = new Set<string>();
  /** Outstanding email-verification tokens (raw token → record). */
  private readonly verificationTokens = new Map<string, VerificationTokenRecord>();

  constructor(@Inject(DB_HANDLE) private readonly db: SpaceCadetDb) {
    this.seedDevAccounts();
  }

  devAdapterEnabled(): boolean {
    // Explicit opt-in only: the dev adapter (seeded demo accounts, HMAC dev
    // tokens) must never be reachable in a production deployment unless the
    // operator deliberately sets ALLOW_DEV_ADAPTER_IN_PRODUCTION=true
    // (e.g. a public demo). NODE_ENV=production alone disables it.
    if (process.env['AUTH_DEV_ADAPTER_ENABLED'] === 'false') return false;
    if (process.env['NODE_ENV'] === 'production') {
      return process.env['ALLOW_DEV_ADAPTER_IN_PRODUCTION'] === 'true';
    }
    return true;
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
        tokenVersion: 0,
        // Seeded demo accounts are pre-approved + verified so local flows
        // (and the existing test suite) keep working unchanged.
        accountKind: account.email === 'zuhura@spacecadet.example' ? 'customer' : 'seller',
        emailVerified: true,
        sellerStatus: account.email === 'zuhura@spacecadet.example' ? 'not_applied' : 'approved',
        sellerBusinessName: null,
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
      throw errors.unavailable(
        this.getOidcVerifier()
          ? 'Password login is disabled — use the identity provider (OIDC) login flow'
          : 'Authentication provider is not configured (ADR-002 pending)',
      );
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
    /** Chosen account type at signup (default customer). */
    accountKind?: SignupAccountKind;
    /** Optional business name for seller signups. */
    businessName?: string;
  }): Promise<{ token: string; principal: Principal; verificationToken: string }> {
    if (!this.devAdapterEnabled()) {
      throw errors.unavailable('Registration provider is not configured (ADR-002 pending)');
    }
    const email = input.email.toLowerCase();
    if (this.devUsers.has(email)) throw errors.conflict('EMAIL_TAKEN', 'An account with this email already exists');
    if (this.deletedEmails.has(email)) {
      throw errors.conflict(
        'EMAIL_DELETED',
        'This email belonged to a deleted account and cannot be re-registered',
      );
    }
    const phoneE164 = input.phone ? normalizePhone(input.phone, input.countryCode ?? 'TZ') : null;
    const accountKind: SignupAccountKind = input.accountKind === 'seller' ? 'seller' : 'customer';
    const user: DevUserRecord = {
      userId: randomUUID(),
      email,
      displayName: input.displayName,
      passwordHash: this.hashPassword(input.password),
      phoneE164,
      tokenVersion: 0,
      accountKind,
      emailVerified: false,
      sellerStatus: accountKind === 'seller' ? 'pending' : 'not_applied',
      sellerBusinessName: input.businessName?.trim() ? input.businessName.trim().slice(0, 200) : null,
    };
    this.devUsers.set(email, user);
    this.membershipStore.set(user.userId, []);
    await this.ensureUserRow(user);
    const principal = await this.principalFor(user);
    const verificationToken = this.issueVerificationToken(user);
    // In production the token is emailed (dev adapter: returned + logged
    // so local flows can complete; never when NODE_ENV=production since
    // the dev adapter itself is disabled there).
    process.stdout.write(
      `[dev-auth] email verification for ${email}: ${verificationToken}\n`,
    );
    return { token: this.signToken(user.userId), principal, verificationToken };
  }

  /** Issue a single-use email verification token (24h TTL). */
  private issueVerificationToken(user: DevUserRecord): string {
    const token = randomUUID();
    this.verificationTokens.set(token, {
      userId: user.userId,
      email: user.email,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      kind: 'email-verify',
    });
    return token;
  }

  /** Verify an email token → marks the account verified (idempotent-safe). */
  verifyEmailToken(token: string): { email: string } {
    const record = this.verificationTokens.get(token);
    if (!record || record.expiresAt < Date.now() || record.kind !== 'email-verify') {
      throw errors.validation('Verification link is invalid or has expired. Request a new one.');
    }
    this.verificationTokens.delete(token);
    const user = [...this.devUsers.values()].find((u) => u.userId === record.userId);
    if (!user) throw errors.validation('Verification link is invalid or has expired. Request a new one.');
    user.emailVerified = true;
    return { email: user.email };
  }

  /** Resend a verification email (enumeration-safe: always ok). */
  resendVerification(email: string): { ok: true; verificationToken?: string } {
    const user = this.devUsers.get(email.toLowerCase());
    if (!user || user.emailVerified) return { ok: true };
    const verificationToken = this.issueVerificationToken(user);
    process.stdout.write(`[dev-auth] email verification for ${user.email}: ${verificationToken}\n`);
    return { ok: true, verificationToken };
  }

  /** Seller applications awaiting decision (staff ops queue). */
  listSellerApplications(status?: string): SellerApplication[] {
    return [...this.devUsers.values()]
      .filter((u) => u.accountKind === 'seller')
      .filter((u) => !status || u.sellerStatus === status)
      .map((u) => ({
        userId: u.userId,
        email: u.email,
        displayName: u.displayName,
        businessName: u.sellerBusinessName,
        status: u.sellerStatus === 'approved' ? 'approved' : u.sellerStatus === 'rejected' ? 'rejected' : 'pending',
        appliedAt: new Date().toISOString(),
        decidedAt: u.sellerStatus === 'approved' || u.sellerStatus === 'rejected' ? new Date().toISOString() : null,
        decidedBy: null,
      }));
  }

  decideSellerApplication(userId: string, decision: 'approved' | 'rejected'): SellerApplication {
    const user = [...this.devUsers.values()].find((u) => u.userId === userId);
    if (!user || user.accountKind !== 'seller') throw errors.notFound('Seller application');
    user.sellerStatus = decision;
    return {
      userId: user.userId,
      email: user.email,
      displayName: user.displayName,
      businessName: user.sellerBusinessName,
      status: decision,
      appliedAt: new Date().toISOString(),
      decidedAt: new Date().toISOString(),
      decidedBy: null,
    };
  }

  /** Snapshot of a user's signup/verification/approval state. */
  signupStateFor(userId: string): {
    accountKind: SignupAccountKind;
    emailVerified: boolean;
    sellerStatus: DevUserRecord['sellerStatus'];
    sellerBusinessName: string | null;
  } | null {
    const user = [...this.devUsers.values()].find((u) => u.userId === userId);
    if (!user) return null;
    return {
      accountKind: user.accountKind,
      emailVerified: user.emailVerified,
      sellerStatus: user.sellerStatus,
      sellerBusinessName: user.sellerBusinessName,
    };
  }

  /** True when the principal may create/publish listings. */
  canSell(userId: string): boolean {
    const user = [...this.devUsers.values()].find((u) => u.userId === userId);
    if (!user) return false; // unknown dev user — listings service decides for OIDC
    if (user.accountKind === 'customer') return true; // individuals may list as themselves
    return user.sellerStatus === 'approved';
  }

  // ── Google sign-in (ID token from Google Identity Services) ──────────

  private googleVerifier: OidcVerifier | null | undefined;

  private getGoogleVerifier(): OidcVerifier | null {
    if (this.googleVerifier !== undefined) return this.googleVerifier;
    const clientId = process.env['GOOGLE_CLIENT_ID']?.trim();
    if (!clientId) {
      this.googleVerifier = null;
      return null;
    }
    this.googleVerifier = new OidcVerifier({
      issuer: GOOGLE_ISSUER,
      clientId,
      jwksUri: GOOGLE_JWKS_URI,
      algorithms: ['RS256'],
    });
    return this.googleVerifier;
  }

  /**
   * Verify a Google ID token and find-or-create the SpaceCadet account.
   * The token's email is trusted only when Google asserts
   * email_verified=true. Google accounts are email-verified by definition
   * (Google verified the address before issuing the token).
   */
  async loginWithGoogle(idToken: string): Promise<{ token: string; principal: Principal; isNewUser: boolean }> {
    if (!this.devAdapterEnabled()) {
      throw errors.unavailable('Authentication provider is not configured (ADR-002 pending)');
    }
    const verifier = this.getGoogleVerifier();
    if (!verifier) {
      throw errors.unavailable('Google sign-in is not configured (set GOOGLE_CLIENT_ID)');
    }
    let claims: OidcClaims;
    try {
      claims = await verifier.verify(idToken);
    } catch {
      throw errors.unauthorized();
    }
    if (!claims.email || claims.email_verified !== true) {
      throw errors.forbidden('Google account email is not verified');
    }
    const email = claims.email.toLowerCase();
    const displayName = claims.name ?? email;
    let user = this.devUsers.get(email);
    let isNewUser = false;
    if (!user) {
      if (this.deletedEmails.has(email)) {
        throw errors.conflict('EMAIL_DELETED', 'This email belonged to a deleted account and cannot be re-registered');
      }
      user = {
        userId: randomUUID(),
        email,
        displayName,
        passwordHash: this.hashPassword(randomUUID()), // unusable random password; Google-only
        phoneE164: claims.phone_number ?? null,
        tokenVersion: 0,
        accountKind: 'customer',
        emailVerified: true,
        sellerStatus: 'not_applied',
        sellerBusinessName: null,
      };
      this.devUsers.set(email, user);
      this.membershipStore.set(user.userId, []);
      isNewUser = true;
    } else {
      user.emailVerified = true;
      if (claims.name && claims.name !== user.displayName) user.displayName = claims.name;
    }
    await this.ensureUserRow(user);
    const principal = await this.principalFor(user);
    return { token: this.signToken(user.userId), principal, isNewUser };
  }

  /**
   * Resolve a Bearer token to a principal.
   * Order: (1) configured production OIDC verifier (JWKS), (2) dev adapter
   * tokens — only when the dev adapter is enabled (never in production).
   * Returns null on any failure; the guard turns that into 401.
   */
  async resolvePrincipal(token: string): Promise<Principal | null> {
    const oidcPrincipal = await this.resolveOidcPrincipal(token);
    if (oidcPrincipal) return oidcPrincipal;
    if (!this.devAdapterEnabled()) return null;
    const userId = this.verifyToken(token);
    if (!userId) return null;
    const user = [...this.devUsers.values()].find((u) => u.userId === userId);
    if (!user) return null;
    // Session registry + token version: revoked sessions (single sign-out,
    // password change, deletion) fail closed here even if unexpired.
    const decoded = this.decodeToken(token);
    if (!decoded) return null;
    if (decoded.ver !== user.tokenVersion) return null;
    if (!this.devSessions.has(decoded.jti)) return null;
    const principal = await this.principalFor(user);
    return { ...principal, tokenId: decoded.jti };
  }

  private oidcVerifier: OidcVerifier | null | undefined;

  private getOidcVerifier(): OidcVerifier | null {
    if (this.oidcVerifier === undefined) {
      const config = oidcConfigFromEnv();
      this.oidcVerifier = config ? new OidcVerifier(config) : null;
    }
    return this.oidcVerifier;
  }

  private async resolveOidcPrincipal(token: string): Promise<Principal | null> {
    const verifier = this.getOidcVerifier();
    if (!verifier) return null;
    let claims: OidcClaims;
    try {
      claims = await verifier.verify(token);
    } catch {
      return null; // fail closed — guard will 401
    }
    await this.ensureOidcUserRow(claims);
    const persisted = await this.loadPersistedMemberships(claims.sub).catch(() => [] as Membership[]);
    const granted = this.membershipStore.get(claims.sub) ?? [];
    const byParty = new Map<string, Membership>();
    for (const m of [...persisted, ...granted]) byParty.set(m.partyId, m);
    const memberships = [...byParty.values()];
    const knownRoles = PLATFORM_STAFF_ROLES as readonly string[];
    const staffRoles = (Array.isArray(claims.spacecadet_roles) ? claims.spacecadet_roles : [])
      .filter((r): r is PlatformStaffRole => typeof r === 'string' && knownRoles.includes(r));
    return {
      userId: claims.sub,
      email: claims.email ?? '',
      displayName: claims.name ?? claims.email ?? claims.sub,
      memberships,
      staffRoles,
      devAdapter: false,
      mfaVerified: claimsShowMfa(claims),
      tokenId: null,
    };
  }

  private async ensureOidcUserRow(claims: OidcClaims): Promise<void> {
    try {
      const existing = await this.db.select().from(users).where(eq(users.id, claims.sub));
      if (existing.length === 0) {
        await this.db.insert(users).values({
          id: claims.sub,
          authSubject: claims.sub,
          email: claims.email ?? null,
          phoneE164: claims.phone_number ?? null,
          status: 'active',
        });
        await this.db.insert(userProfiles).values({
          userId: claims.sub,
          displayName: claims.name ?? claims.email ?? '',
        });
      }
    } catch {
      /* embedded dev DB without migrations — auth still resolves in-memory */
    }
  }

  private async principalFor(user: DevUserRecord): Promise<Principal> {
    const isAdminEmail = user.email === 'admin@spacecadet.example';
    // Merge persisted memberships (organizations created via the API, the
    // individual party, test-granted rows) with any in-memory grants. The
    // personal party guarantees listing creation always has a valid
    // represented party.
    const personalPartyId = await this.ensurePersonalParty(user);
    const persisted = await this.loadPersistedMemberships(user.userId).catch(() => [] as Membership[]);
    const granted = this.membershipStore.get(user.userId) ?? [];
    const byParty = new Map<string, Membership>();
    for (const m of [...persisted, ...granted]) byParty.set(m.partyId, m);
    if (!byParty.has(personalPartyId)) {
      byParty.set(personalPartyId, { partyId: personalPartyId, role: 'owner', status: 'active' });
    }
    const memberships = [...byParty.values()];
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
      tokenId: null, // set by resolvePrincipal from the presented token
    };
  }

  private async loadPersistedMemberships(userId: string): Promise<Membership[]> {
    const rows = await this.db
      .select()
      .from(partyMemberships)
      .where(eq(partyMemberships.userId, userId));
    return rows.map((r) => ({
      partyId: r.partyId,
      role: r.role,
      status: r.status,
    }));
  }

  private async ensureUserRow(user: DevUserRecord): Promise<void> {
    try {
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

  /**
   * Guarantee every user has an individual ("personal") party so they can
   * publish as themselves without first creating an organization. The row
   * is created once and linked with an owner membership; subsequent calls
   * resolve from cache. The party id is then handed to the seed demo
   * organization so the demo seller can also represent "Lakeview Stays".
   */
  private async ensurePersonalParty(user: DevUserRecord): Promise<string> {
    const cached = this.personalPartyByUser.get(user.userId);
    if (cached) return cached;
    try {
      const existing = await this.db
        .select()
        .from(partyMemberships)
        .where(eq(partyMemberships.userId, user.userId));
      const individual = existing.find((m) => m.status === 'active');
      const partyRows = individual
        ? await this.db.select().from(parties).where(eq(parties.id, individual.partyId))
        : [];
      const personal = partyRows.find((p) => p.kind === 'individual');
      if (personal) {
        this.personalPartyByUser.set(user.userId, personal.id);
        return personal.id;
      }
      const partyId = randomUUID();
      await this.db.insert(parties).values({
        id: partyId,
        kind: 'individual',
        displayName: user.displayName,
        countryCode: 'TZ',
      });
      await this.db.insert(partyMemberships).values({
        id: randomUUID(),
        userId: user.userId,
        partyId,
        role: 'owner',
        status: 'active',
        invitedByUserId: user.userId,
      });
      this.personalPartyByUser.set(user.userId, partyId);
      return partyId;
    } catch {
      // Embedded dev DBs without migrations: fall back to an in-memory id so
      // the dev adapter flow (and its tests) keep working.
      const fallback = randomUUID();
      this.personalPartyByUser.set(user.userId, fallback);
      return fallback;
    }
  }

  private signToken(userId: string): string {
    const user = [...this.devUsers.values()].find((u) => u.userId === userId);
    const jti = randomUUID();
    this.devSessions.set(jti, userId);
    this.devSessionIssuedAt.set(jti, new Date().toISOString());
    const payload = Buffer.from(
      JSON.stringify({
        sub: userId,
        jti,
        ver: user?.tokenVersion ?? 0,
        exp: Date.now() + TOKEN_TTL_MS,
      }),
    ).toString('base64url');
    const signature = createHmac('sha256', this.secret()).update(payload).digest('base64url');
    return `${payload}.${signature}`;
  }

  private decodeToken(token: string): { sub: string; jti: string; ver: number; exp: number } | null {
    const [payload, signature] = token.split('.');
    if (!payload || !signature) return null;
    const expected = createHmac('sha256', this.secret()).update(payload).digest('base64url');
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        sub: string;
        jti?: string;
        ver?: number;
        exp: number;
      };
      if (decoded.exp < Date.now()) return null;
      return {
        sub: decoded.sub,
        jti: decoded.jti ?? '',
        ver: decoded.ver ?? 0,
        exp: decoded.exp,
      };
    } catch {
      return null;
    }
  }

  private verifyToken(token: string): string | null {
    return this.decodeToken(token)?.sub ?? null;
  }

  // ── Account security surface (used by AccountService) ────────────────

  verifyDevPassword(userId: string, password: string): boolean {
    const user = [...this.devUsers.values()].find((u) => u.userId === userId);
    if (!user) return false;
    return this.verifyPassword(password, user.passwordHash);
  }

  setDevPassword(userId: string, newPassword: string): void {
    const user = [...this.devUsers.values()].find((u) => u.userId === userId);
    if (user) user.passwordHash = this.hashPassword(newPassword);
  }

  updateDevProfile(userId: string, patch: { displayName?: string; phoneE164?: string | null }): void {
    const user = [...this.devUsers.values()].find((u) => u.userId === userId);
    if (!user) return;
    if (patch.displayName !== undefined) user.displayName = patch.displayName;
    if (patch.phoneE164 !== undefined) user.phoneE164 = patch.phoneE164;
  }

  listDevSessions(userId: string): DevSessionInfo[] {
    const sessions: DevSessionInfo[] = [];
    for (const [jti, owner] of this.devSessions) {
      if (owner !== userId) continue;
      sessions.push({
        tokenId: jti,
        issuedAt: this.devSessionIssuedAt.get(jti) ?? new Date().toISOString(),
        expiresAt: new Date(Date.now() + TOKEN_TTL_MS).toISOString(),
      });
    }
    return sessions.sort((a, b) => a.issuedAt.localeCompare(b.issuedAt));
  }

  revokeDevSession(userId: string, tokenId: string): boolean {
    if (this.devSessions.get(tokenId) !== userId) return false;
    this.devSessions.delete(tokenId);
    this.devSessionIssuedAt.delete(tokenId);
    return true;
  }

  revokeAllDevSessions(userId: string): void {
    const user = [...this.devUsers.values()].find((u) => u.userId === userId);
    if (user) user.tokenVersion += 1;
    for (const [jti, owner] of [...this.devSessions]) {
      if (owner === userId) {
        this.devSessions.delete(jti);
        this.devSessionIssuedAt.delete(jti);
      }
    }
  }

  /** Password rotation: keep the caller's session, revoke all others. */
  revokeOtherSessions(userId: string, keepTokenId: string | null): void {
    for (const [jti, owner] of [...this.devSessions]) {
      if (owner === userId && jti !== keepTokenId) {
        this.devSessions.delete(jti);
        this.devSessionIssuedAt.delete(jti);
      }
    }
  }

  /**
   * Destroy a dev account (deletion): record gone (login fails forever),
   * email tombstoned against re-registration, all sessions revoked.
   */
  destroyDevUser(userId: string, email: string): void {
    for (const [key, record] of [...this.devUsers]) {
      if (record.userId === userId) this.devUsers.delete(key);
    }
    this.deletedEmails.add(email.toLowerCase());
    this.revokeAllDevSessions(userId);
    this.membershipStore.delete(userId);
    this.personalPartyByUser.delete(userId);
  }

  isDeletedEmail(email: string): boolean {
    return this.deletedEmails.has(email.toLowerCase());
  }
}

class ApiError401 extends Error {
  status = 401;
  constructor() {
    super('Invalid email or password');
  }
}
