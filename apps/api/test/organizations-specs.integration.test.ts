/**
 * Organization creation + category specification persistence (polish brief
 * §3/§4). Exercises the real HTTP surface with an embedded Postgres:
 *  - a fresh user immediately represents an individual party (no org needed),
 *  - creating an organization makes it selectable without re-login,
 *  - listings can be created against an organization and against the
 *    personal party, and both are reflected in seller listings,
 *  - asset specifications sent at creation are persisted on the typed
 *    detail tables and returned on the public listing detail,
 *  - the public detail exposes a seller summary with the party kind.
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

let app: INestApplication;
let server: ReturnType<INestApplication['getHttpServer']>;
let token = '';
let customerToken = '';

interface PartyRow {
  id: string;
  kind: string;
  displayName: string;
  role: string;
}

async function login(email: string): Promise<string> {
  const res = await request(server)
    .post('/api/v1/auth/login')
    .send({ email, password: 'demo-password-123' })
    .expect(201);
  return (res.body as { accessToken: string }).accessToken;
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
  token = await login('seller@spacecadet.example');
  customerToken = await login('zuhura@spacecadet.example');
}, 120_000);

afterAll(async () => {
  await app.close();
});

describe('organization creation and personal party', () => {
  it('lists a personal party for a user who never created an organization', async () => {
    const res = await request(server)
      .get('/api/v1/organizations')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const parties = res.body as PartyRow[];
    const personal = parties.find((p) => p.kind === 'individual');
    expect(personal).toBeDefined();
    expect(personal!.role).toBe('owner');
    expect(personal!.displayName.length).toBeGreaterThan(0);
  });

  it('resolves the personal party endpoint', async () => {
    const res = await request(server)
      .get('/api/v1/organizations/me/personal')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect((res.body as PartyRow).kind).toBe('individual');
  });

  it('creates an organization and it is immediately listed for the same token', async () => {
    const created = await request(server)
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${token}`)
      .send({ legalName: 'Lakeview Stays Ltd' })
      .expect(201);
    const org = created.body as { id: string; legalName: string; role: string };
    expect(org.role).toBe('owner');

    const list = await request(server)
      .get('/api/v1/organizations')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const parties = list.body as PartyRow[];
    expect(parties.some((p) => p.id === org.id && p.kind === 'organization' && p.displayName === 'Lakeview Stays Ltd')).toBe(true);
  });

  it('rejects an empty organization name', async () => {
    await request(server)
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${token}`)
      .send({ legalName: '' })
      .expect(400);
  });
});

describe('listing creation against personal and organization parties', () => {
  let personalPartyId = '';
  let orgPartyId = '';

  beforeAll(async () => {
    const list = await request(server)
      .get('/api/v1/organizations')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const parties = list.body as PartyRow[];
    personalPartyId = parties.find((p) => p.kind === 'individual')!.id;
    orgPartyId = parties.find((p) => p.kind === 'organization')!.id;
  });

  it('creates a vehicle listing as the individual with persisted specs', async () => {
    const assetRes = await request(server)
      .post(`/api/v1/organizations/${personalPartyId}/assets`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'vehicle',
        countryCode: 'TZ',
        partyRole: 'owner',
        details: {
          make: 'Toyota',
          model: 'RAV4',
          year: 2019,
          transmission: 'automatic',
          vehicleCategory: 'suv',
          mileageKm: 85000,
          passengerCapacity: 5,
          condition: 'good',
        },
      })
      .expect(201);
    const assetId = (assetRes.body as { id: string }).id;

    const listingRes = await request(server)
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        assetId,
        representedPartyId: personalPartyId,
        categorySlug: 'vehicles',
        title: 'RAV4 for daily hire in Mwanza',
        description: 'Well maintained, insurance included.',
        locale: 'en',
        countryCode: 'TZ',
      })
      .expect(201);
    const listingId = (listingRes.body as { id: string }).id;

    const detail = await request(server)
      .get(`/api/v1/listings/${listingId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const body = detail.body as {
      representedPartyId: string;
      asset: { details: Record<string, unknown> } | null;
      seller: { kind: string; displayName: string } | null;
    };
    expect(body.representedPartyId).toBe(personalPartyId);
    expect(body.asset?.details?.['make']).toBe('Toyota');
    expect(body.asset?.details?.['year']).toBe(2019);
    expect(body.seller?.kind).toBe('individual');
  });

  it('creates a land listing for the organization with normalized area', async () => {
    const assetRes = await request(server)
      .post(`/api/v1/organizations/${orgPartyId}/assets`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        type: 'land_parcel',
        countryCode: 'TZ',
        partyRole: 'authorized_advertiser',
        details: {
          landType: 'residential',
          areaValue: 2,
          areaUnit: 'acre',
          plotReference: 'Block 12, Plot 45',
          intendedUse: 'Residential housing',
          hasRoadAccess: 'gravel',
          documentationNotes: 'Title deed available on viewing.',
        },
      })
      .expect(201);
    const assetId = (assetRes.body as { id: string }).id;

    const listingRes = await request(server)
      .post('/api/v1/listings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        assetId,
        representedPartyId: orgPartyId,
        categorySlug: 'land',
        title: 'Two acre residential plot near Igoma',
        description: 'Level plot with road frontage.',
        locale: 'en',
        countryCode: 'TZ',
      })
      .expect(201);
    const listingId = (listingRes.body as { id: string }).id;

    const detail = await request(server)
      .get(`/api/v1/listings/${listingId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const body = detail.body as {
      asset: { details: Record<string, unknown> } | null;
      seller: { kind: string; displayName: string } | null;
    };
    expect(body.asset?.details?.['landType']).toBe('residential');
    expect(body.asset?.details?.['plotReference']).toBe('Block 12, Plot 45');
    expect(Number(body.asset?.details?.['areaSqmNormalized'])).toBeCloseTo(8093.72, 1);
    expect(body.seller?.kind).toBe('organization');
    expect(body.seller?.displayName).toBe('Lakeview Stays Ltd');
  });

  it('rejects creating an asset for a party the caller does not represent', async () => {
    const someoneElses = await request(server)
      .get('/api/v1/organizations')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const foreignParty = (someoneElses.body as PartyRow[]).find((p) => p.kind === 'individual')!.id;
    await request(server)
      .post(`/api/v1/organizations/${foreignParty}/assets`)
      .set('Authorization', `Bearer ${token}`)
      .send({ type: 'vehicle', countryCode: 'TZ' })
      .expect(403);
  });

  it('shows both listings in the seller mine list', async () => {
    const mine = await request(server)
      .get('/api/v1/listings/mine/listings')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const titles = (mine.body as Array<{ title: string }>).map((l) => l.title);
    expect(titles).toContain('RAV4 for daily hire in Mwanza');
    expect(titles).toContain('Two acre residential plot near Igoma');
  });
});
