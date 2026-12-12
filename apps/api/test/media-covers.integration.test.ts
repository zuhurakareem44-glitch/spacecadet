/**
 * Regression suite for the "404 poster on recommended listings" bug and
 * its sibling surfaces (detail, saved, related, search covers).
 *
 * Root cause (verified live before the fix):
 *  - discovery/search returned `coverObjectKey` as a WEB-RELATIVE path
 *    (`/catalogue/.../01-cover.jpg`). The web origin serves it (200) but
 *    the API origin 404s it — any client resolving against the API base
 *    got a broken poster.
 *  - detail/related/saved payloads carried NO cover field at all, so the
 *    recommended rail inside a listing had no loadable poster.
 *
 * Every test here FAILS against the pre-fix payloads (relative key or
 * missing field) and passes once the API emits one absolute, loadable
 * cover URL from a single resolver (apps/api/src/common/media.ts).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { AuthGuard } from '../src/auth/auth.guard.js';
import { AuthService } from '../src/auth/auth.service.js';
import { Reflector } from '@nestjs/core';
import { ApiExceptionFilter } from '../src/common/exception.filter.js';
import { pickCoverUrl, resolveMediaUrl } from '../src/common/media.js';

let app: INestApplication;
let server: ReturnType<INestApplication['getHttpServer']>;
let customerToken = '';

interface SearchItem {
  id: string;
  slug: string | null;
  coverObjectKey?: string | null;
}

async function login(email: string): Promise<string> {
  const res = await request(server)
    .post('/api/v1/auth/login')
    .send({ email, password: 'demo-password-123' })
    .expect(201);
  return (res.body as { accessToken: string }).accessToken;
}

/** Assert a cover value is an ABSOLUTE http(s) URL to a catalogue path. */
function expectAbsoluteCatalogueCover(value: unknown): string {
  expect(typeof value).toBe('string');
  const url = value as string;
  expect(url).toMatch(/^https?:\/\//);
  expect(url).toContain('/catalogue/');
  expect(url).not.toMatch(/%20|\s/);
  expect(() => new URL(url)).not.toThrow();
  return url;
}

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalGuards(new AuthGuard(app.get(AuthService), app.get(Reflector)));
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.init();
  server = app.getHttpServer();

  await request(server).post('/api/v1/demo/seed').expect(201);
  customerToken = await login('zuhura@spacecadet.example');
}, 120_000);

afterAll(async () => {
  await app.close();
});

describe('media URL resolver (unit)', () => {
  const WEB = 'https://spacecadet-reg-a939.vercel.app';

  it('resolves catalogue keys to the WEB origin (never the API origin)', () => {
    expect(resolveMediaUrl('/catalogue/stays/x/01-cover.jpg')).toBe(
      `${WEB}/catalogue/stays/x/01-cover.jpg`,
    );
    expect(resolveMediaUrl('catalogue/stays/x/01-cover.jpg')).toBe(
      `${WEB}/catalogue/stays/x/01-cover.jpg`,
    );
  });

  it('trims stray whitespace and normalises slashes', () => {
    expect(resolveMediaUrl('  //catalogue/vehicles/rav4/01-cover.jpg ')).toBe(
      `${WEB}/catalogue/vehicles/rav4/01-cover.jpg`,
    );
  });

  it('passes absolute URLs through and returns null for empties', () => {
    expect(resolveMediaUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(resolveMediaUrl(null)).toBeNull();
    expect(resolveMediaUrl('')).toBeNull();
    expect(resolveMediaUrl('   ')).toBeNull();
    expect(resolveMediaUrl(undefined)).toBeNull();
  });

  it('picks the cover-approved poster, then lowest sort order', () => {
    const media = [
      { objectKey: '/catalogue/stays/x/02.jpg', moderationState: 'approved', sortOrder: 1 },
      { objectKey: '/catalogue/stays/x/01-cover.jpg', moderationState: 'approved', isCover: true, sortOrder: 0 },
      { objectKey: '/catalogue/stays/x/03.jpg', moderationState: 'approved', sortOrder: 2 },
    ];
    expect(pickCoverUrl(media)).toBe(`${WEB}/catalogue/stays/x/01-cover.jpg`);
  });

  it('never returns an unapproved or pending poster', () => {
    expect(
      pickCoverUrl([
        { objectKey: '/catalogue/stays/x/hidden.jpg', moderationState: 'rejected' },
        { objectKey: '/catalogue/stays/x/01-cover.jpg', moderationState: 'pending_processing' },
      ]),
    ).toBeNull();
    expect(pickCoverUrl([])).toBeNull();
    expect(pickCoverUrl(null)).toBeNull();
  });
});

describe('cover contract over HTTP (regression: 404 poster)', () => {
  let firstItem: SearchItem;

  it('search items carry an ABSOLUTE loadable cover (was: web-relative key)', async () => {
    const res = await request(server).get('/api/v1/listings?limit=3').expect(200);
    const items = (res.body as { items: SearchItem[] }).items;
    expect(items.length).toBeGreaterThan(0);
    firstItem = items[0]!;
    expectAbsoluteCatalogueCover(firstItem.coverObjectKey);
  });

  it('detail payload carries the same absolute cover + resolved media urls', async () => {
    const res = await request(server).get(`/api/v1/listings/${firstItem.id}`).expect(200);
    const body = res.body as {
      coverObjectKey?: string | null;
      media?: Array<{ objectKey?: string; url?: string | null; moderationState?: string }>;
    };
    expectAbsoluteCatalogueCover(body.coverObjectKey);
    const approved = (body.media ?? []).filter((m) => m.moderationState === 'approved');
    expect(approved.length).toBeGreaterThan(0);
    const withUrl = approved.filter((m) => typeof m.url === 'string' && m.url !== '');
    expect(withUrl.length).toBe(approved.length);
    expectAbsoluteCatalogueCover(withUrl[0]!.url);
  });

  it('related (recommended) listings carry covers — the reported 404 case', async () => {
    const res = await request(server).get(`/api/v1/listings/${firstItem.id}/related`).expect(200);
    const related = res.body as Array<SearchItem & { media?: unknown[] }>;
    const withCovers = related.filter(
      (r) => typeof r.coverObjectKey === 'string' && r.coverObjectKey !== '',
    );
    // Every related listing that has an approved photo must expose a cover.
    const withMedia = related.filter(
      (r) => Array.isArray(r.media) && (r.media as unknown[]).length > 0,
    );
    expect(withMedia.length).toBeGreaterThan(0);
    expect(withCovers.length).toBe(withMedia.length);
    for (const r of withCovers) expectAbsoluteCatalogueCover(r.coverObjectKey);
  });

  it('saved listings carry covers too (saved tab posters)', async () => {
    await request(server)
      .post(`/api/v1/listings/${firstItem.id}/save`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(201);
    const res = await request(server)
      .get('/api/v1/listings/mine/saved')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const saved = res.body as Array<SearchItem>;
    const mine = saved.find((s) => s.id === firstItem.id);
    expect(mine).toBeTruthy();
    expectAbsoluteCatalogueCover(mine!.coverObjectKey);
  });
});
