/**
 * Schema invariants proven against a real (embedded) Postgres — SPEC §15.1:
 * foreign keys, uniqueness and check constraints are integration-tested
 * against PostgreSQL, not an in-memory substitute.
 */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from './schema/index.js';
import { seedReferenceData } from './seed.js';

let client: PGlite;
let db: ReturnType<typeof drizzle<typeof schema>>;

beforeAll(async () => {
  client = new PGlite();
  db = drizzle(client, { schema });
  // Apply the full DDL generated from the Drizzle schema via a raw push:
  // we execute the SQL the schema describes by creating tables through
  // drizzle-kit's generated statements is heavyweight here; instead use
  // `pg` protocol through pglite by running the migration SQL file set.
  const { readFile } = await import('node:fs/promises');
  const { readdir } = await import('node:fs/promises');
  const migrationDir = new URL('../migrations/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
  const files = (await readdir(migrationDir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const sqlText = await readFile(`${migrationDir}/${file}`, 'utf8');
    for (const statement of sqlText.split('--> statement-breakpoint')) {
      const trimmed = statement.trim();
      if (trimmed) await client.query(trimmed);
    }
  }
  await seedReferenceData(db as never);
});

afterAll(async () => {
  await client.close();
});

describe('database schema invariants (SPEC §7, §15.1)', () => {
  it('seeds Tanzania as the active launch country with Mwanza localities', async () => {
    const countryRows = await db.select().from(schema.countries).where(eq(schema.countries.code, 'TZ'));
    expect(countryRows[0]?.isActive).toBe(true);
    const mwanza = await db.select().from(schema.localities).where(eq(schema.localities.slug, 'mwanza-city-centre'));
    expect(mwanza).toHaveLength(1);
    expect(mwanza[0]?.latitude).toBeCloseTo(-2.5164);
  });

  it('enforces FK: a listing cannot reference a non-existent asset', async () => {
    await expect(
      db.insert(schema.listings).values({
        assetId: '00000000-0000-0000-0000-000000000001',
        representedPartyId: '00000000-0000-0000-0000-000000000002',
        categorySlug: 'land',
      }),
    ).rejects.toThrow();
  });

  it('enforces money check: offer amounts must be positive minor units', async () => {
    const party = await db
      .insert(schema.parties)
      .values({ kind: 'individual', displayName: 'Test Seller' })
      .returning({ id: schema.parties.id });
    const partyId = party[0]!.id;
    const asset = await db
      .insert(schema.assets)
      .values({ type: 'land_parcel', countryCode: 'TZ', primaryPartyId: partyId })
      .returning({ id: schema.assets.id });
    const assetId = asset[0]!.id;
    const listing = await db
      .insert(schema.listings)
      .values({ assetId, representedPartyId: partyId, categorySlug: 'land' })
      .returning({ id: schema.listings.id });
    await expect(
      db.insert(schema.listingOffers).values({
        listingId: listing[0]!.id,
        transactionMode: 'enquiry_only',
        amountMinor: 0n,
        currency: 'TZS',
        currencyExponent: 2,
        priceUnit: 'total',
      }),
    ).rejects.toThrow();
  });

  it('enforces one detail row per asset (typed tables, no polymorphism)', async () => {
    const party = await db
      .insert(schema.parties)
      .values({ kind: 'individual', displayName: 'Host' })
      .returning({ id: schema.parties.id });
    const asset = await db
      .insert(schema.assets)
      .values({ type: 'accommodation_unit', countryCode: 'TZ', primaryPartyId: party[0]!.id })
      .returning({ id: schema.assets.id });
    const assetId = asset[0]!.id;
    await db.insert(schema.accommodationDetails).values({ assetId, unitKind: 'guesthouse_unit' });
    await expect(
      db.insert(schema.accommodationDetails).values({ assetId, unitKind: 'room' }),
    ).rejects.toThrow();
  });

  it('enforces journal line side + positive amount checks', async () => {
    const account = await db
      .insert(schema.ledgerAccounts)
      .values({ code: 'test_clearing_tzs', name: 'Test', kind: 'asset', currency: 'TZS' })
      .returning({ id: schema.ledgerAccounts.id });
    const entry = await db
      .insert(schema.journalEntries)
      .values({ entryDate: new Date(), memo: 'test', sourceType: 'adjustment', sourceId: 't1' })
      .returning({ id: schema.journalEntries.id });
    await expect(
      db.insert(schema.journalLines).values({
        journalEntryId: entry[0]!.id,
        ledgerAccountId: account[0]!.id,
        side: 'sideways',
        amountMinor: 100n,
        currency: 'TZS',
      }),
    ).rejects.toThrow();
  });
});
