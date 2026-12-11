/**
 * OIDC verifier tests (ADR-002 production path): real RSA-2048 keypair,
 * hand-rolled JWT signing, in-memory JWKS fetcher. No network.
 */
import { describe, expect, it } from 'vitest';
import { generateKeyPairSync, createSign } from 'node:crypto';
import { claimsShowMfa, OidcVerifier, oidcConfigFromEnv, type JwksFetcher } from '../src/auth/oidc.js';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...(publicKey.export({ format: 'jwk' }) as object), kid: 'test-key-1', use: 'sig', alg: 'RS256' };
const fetcher: JwksFetcher = async () => ({ keys: [jwk as never] });
const config = {
  issuer: 'https://idp.spacecadet.test',
  clientId: 'spacecadet-web',
  jwksUri: 'https://idp.spacecadet.test/.well-known/jwks.json',
  algorithms: ['RS256'] as const,
};
const verifier = new OidcVerifier(config, fetcher);

function signJwt(payload: Record<string, unknown>, header: Record<string, unknown> = { alg: 'RS256', kid: 'test-key-1', typ: 'JWT' }): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = `${enc(header)}.${enc(payload)}`;
  const signer = createSign('RSA-SHA256');
  signer.update(data);
  signer.end();
  return `${data}.${signer.sign(privateKey).toString('base64url')}`;
}

const now = Math.floor(Date.now() / 1000);
const basePayload = {
  iss: config.issuer,
  aud: config.clientId,
  sub: 'user-123',
  exp: now + 3600,
  iat: now,
  email: 'zuhura@example.com',
  name: 'Zuhura Test',
};

describe('OIDC verifier', () => {
  it('accepts a correctly signed token with matching iss/aud', async () => {
    const claims = await verifier.verify(signJwt(basePayload));
    expect(claims.sub).toBe('user-123');
    expect(claims.email).toBe('zuhura@example.com');
  });

  it('rejects tampered payloads', async () => {
    const token = signJwt(basePayload);
    const [h, , s] = token.split('.') as [string, string, string];
    const forgedPayload = Buffer.from(JSON.stringify({ ...basePayload, sub: 'admin' })).toString('base64url');
    await expect(verifier.verify(`${h}.${forgedPayload}.${s}`)).rejects.toThrow(/Invalid signature/);
  });

  it('rejects expired tokens', async () => {
    await expect(verifier.verify(signJwt({ ...basePayload, exp: now - 10 }))).rejects.toThrow(/expired/);
  });

  it('rejects wrong audience and wrong issuer', async () => {
    await expect(verifier.verify(signJwt({ ...basePayload, aud: 'other-app' }))).rejects.toThrow(/Audience/);
    await expect(verifier.verify(signJwt({ ...basePayload, iss: 'https://evil.test' }))).rejects.toThrow(/Issuer/);
  });

  it('rejects alg=none and unknown kids', async () => {
    const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const noneToken = `${enc({ alg: 'none', kid: 'x' })}.${enc(basePayload)}.`;
    await expect(verifier.verify(noneToken)).rejects.toThrow(/not allowed/);
    await expect(verifier.verify(signJwt(basePayload, { alg: 'RS256', kid: 'unknown-key' }))).rejects.toThrow(/Unknown signing key/);
  });

  it('detects MFA from amr claims', () => {
    expect(claimsShowMfa({ sub: 'x', exp: 1, amr: ['pwd', 'mfa'] } as never)).toBe(true);
    expect(claimsShowMfa({ sub: 'x', exp: 1, amr: ['pwd'] } as never)).toBe(false);
  });

  it('config is null unless issuer + client are set (dev mode)', () => {
    expect(oidcConfigFromEnv({})).toBeNull();
    expect(oidcConfigFromEnv({ IDP_ISSUER: 'https://x.test' })).toBeNull();
    expect(oidcConfigFromEnv({ IDP_ISSUER: 'https://x.test/', IDP_CLIENT_ID: 'web' })?.jwksUri).toBe('https://x.test/.well-known/jwks.json');
  });
});
