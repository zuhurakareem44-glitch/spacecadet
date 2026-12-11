/**
 * Production OIDC verification (SPEC §6.1 ID-001, ADR-002 interim→production).
 *
 * Activated purely by env config — no code change needed when the IdP is
 * selected:
 *   IDP_ISSUER=https://issuer.example.com
 *   IDP_CLIENT_ID=spacecadet-web
 *   IDP_JWKS_URI=... (optional; default {issuer}/.well-known/jwks.json)
 *   IDP_ALGORITHMS=RS256 (optional, comma list; 'none' is always rejected)
 *
 * Implementation uses Node crypto only (JWK import + RSA verify) — no new
 * dependency. JWKS is cached with rotation on unknown kid. The dev adapter
 * in AuthService stays disabled whenever NODE_ENV=production.
 */
import { createPublicKey, createVerify, type KeyObject } from 'node:crypto';

export interface OidcConfig {
  issuer: string;
  clientId: string;
  jwksUri: string;
  algorithms: readonly string[];
}

export function oidcConfigFromEnv(env: Record<string, string | undefined> = process.env): OidcConfig | null {
  const issuer = env['IDP_ISSUER']?.trim();
  const clientId = env['IDP_CLIENT_ID']?.trim();
  if (!issuer || !clientId) return null;
  return {
    issuer: issuer.replace(/\/$/, ''),
    clientId,
    jwksUri: env['IDP_JWKS_URI']?.trim() || `${issuer.replace(/\/$/, '')}/.well-known/jwks.json`,
    algorithms: (env['IDP_ALGORITHMS'] ?? 'RS256')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.toLowerCase() !== 'none'),
  };
}

export interface OidcClaims {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  phone_number?: string;
  /** SpaceCadet staff roles asserted by the IdP (filtered to known roles). */
  spacecadet_roles?: unknown;
  amr?: unknown;
  acr?: unknown;
  exp: number;
  iat?: number;
  nbf?: number;
}

export class OidcVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OidcVerificationError';
  }
}

type Jwk = Record<string, unknown> & { kid?: string; kty?: string };

/** Minimal structural typing for the fetch we need (injectable in tests). */
export type JwksFetcher = (uri: string) => Promise<{ keys: Jwk[] }>;

const defaultFetcher: JwksFetcher = async (uri) => {
  const res = await fetch(uri, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new OidcVerificationError(`JWKS fetch failed: ${res.status}`);
  return (await res.json()) as { keys: Jwk[] };
};

export class OidcVerifier {
  private cache = new Map<string, KeyObject>();
  private fetchedAt = 0;
  private static readonly TTL_MS = 5 * 60 * 1000;

  constructor(
    private readonly config: OidcConfig,
    private readonly fetcher: JwksFetcher = defaultFetcher,
  ) {}

  private async keyFor(kid: string): Promise<KeyObject> {
    const fresh = Date.now() - this.fetchedAt < OidcVerifier.TTL_MS;
    const cached = this.cache.get(kid);
    if (cached && fresh) return cached;
    const doc = await this.fetcher(this.config.jwksUri);
    this.cache.clear();
    for (const jwk of doc.keys) {
      if (typeof jwk.kid !== 'string') continue;
      try {
        this.cache.set(jwk.kid, createPublicKey({ key: jwk as never, format: 'jwk' }));
      } catch {
        /* skip unusable keys; verification will fail closed */
      }
    }
    this.fetchedAt = Date.now();
    const key = this.cache.get(kid);
    if (!key) throw new OidcVerificationError(`Unknown signing key id: ${kid}`);
    return key;
  }

  async verify(token: string, nowSeconds = Math.floor(Date.now() / 1000)): Promise<OidcClaims> {
    const parts = token.split('.');
    if (parts.length !== 3) throw new OidcVerificationError('Malformed JWT');
    const [headerB64, payloadB64, signatureB64] = parts as [string, string, string];
    let header: { alg?: string; kid?: string };
    let payload: Record<string, unknown>;
    try {
      header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as typeof header;
      payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as Record<string, unknown>;
    } catch {
      throw new OidcVerificationError('Undecodable JWT segments');
    }
    if (!header.alg || !this.config.algorithms.includes(header.alg)) {
      throw new OidcVerificationError(`Algorithm not allowed: ${header.alg ?? '(missing)'}`);
    }
    if (!header.kid) throw new OidcVerificationError('Missing kid');
    const key = await this.keyFor(header.kid);
    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const valid = verifier.verify(key, Buffer.from(signatureB64, 'base64url'));
    if (!valid) throw new OidcVerificationError('Invalid signature');

    const exp = payload['exp'];
    if (typeof exp !== 'number' || exp <= nowSeconds) throw new OidcVerificationError('Token expired');
    if (typeof payload['nbf'] === 'number' && payload['nbf'] > nowSeconds) {
      throw new OidcVerificationError('Token not yet valid');
    }
    if (payload['iss'] !== this.config.issuer) throw new OidcVerificationError('Issuer mismatch');
    const aud = payload['aud'];
    const audiences = Array.isArray(aud) ? aud : [aud];
    if (!audiences.includes(this.config.clientId)) throw new OidcVerificationError('Audience mismatch');
    if (typeof payload['sub'] !== 'string' || payload['sub'].length === 0) {
      throw new OidcVerificationError('Missing subject');
    }
    return payload as unknown as OidcClaims;
  }
}

/** MFA evidence from amr/acr claims (step-up, §12.1). */
export function claimsShowMfa(claims: OidcClaims): boolean {
  const amr = Array.isArray(claims.amr) ? claims.amr.map(String) : [];
  const acr = typeof claims.acr === 'string' ? claims.acr : '';
  return amr.some((m) => ['mfa', 'otp', 'hwk', 'pwd+otp'].includes(m)) || /mfa/i.test(acr);
}
