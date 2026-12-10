/**
 * Seed reference data + demo marketplace content.
 * Used by: local dev (PGlite or Postgres), API demo mode, and tests.
 * Idempotent: re-running does not duplicate rows.
 */
import { eq } from 'drizzle-orm';
import type { SpaceCadetDb } from './client.js';
import {
  administrativeAreas,
  countries,
  currencies,
  featureFlags,
  feeRules,
  ledgerAccounts,
  localities,
} from './schema/index.js';
import {
  FEATURE_FLAGS_SEED,
  LEDGER_ACCOUNTS,
  MWANZA_AREAS,
  MWANZA_LOCALITIES,
  CURRENCIES,
  REGIONAL_COUNTRIES,
  TANZANIA,
  TZ_FEE_RULE,
} from './seed-data.js';

export async function seedReferenceData(db: SpaceCadetDb): Promise<void> {
  const allCountries = [
    TANZANIA,
    ...REGIONAL_COUNTRIES.map((c) => ({ ...c, hierarchyLevels: [...c.hierarchyLevels] })),
  ];
  for (const country of allCountries) {
    const existing = await db.select().from(countries).where(eq(countries.code, country.code));
    if (existing.length === 0) {
      await db.insert(countries).values({
        code: country.code,
        name: country.name,
        defaultLocale: country.defaultLocale,
        defaultCurrency: country.defaultCurrency,
        defaultTimeZone: country.defaultTimeZone,
        callingCode: country.callingCode,
        isActive: country.code === 'TZ',
        hierarchyLevels: [...country.hierarchyLevels],
      });
    }
  }

  for (const currency of CURRENCIES) {
    const existing = await db.select().from(currencies).where(eq(currencies.code, currency.code));
    if (existing.length === 0) {
      await db.insert(currencies).values({ ...currency });
    }
  }

  // Mwanza administrative hierarchy (region → district → ward).
  const areaIdByName = new Map<string, string>();
  for (const area of MWANZA_AREAS) {
    const parentId = area.parentName ? (areaIdByName.get(area.parentName) ?? null) : null;
    const inserted = await db
      .insert(administrativeAreas)
      .values({ countryCode: 'TZ', parentId, level: area.level, name: area.name })
      .returning();
    const row = inserted[0];
    if (row) areaIdByName.set(area.name, row.id);
  }

  for (const locality of MWANZA_LOCALITIES) {
    const existing = await db
      .select()
      .from(localities)
      .where(eq(localities.slug, locality.slug));
    if (existing.length > 0) continue;
    await db.insert(localities).values({
      countryCode: 'TZ',
      administrativeAreaId: areaIdByName.get(locality.areaName) ?? null,
      kind: locality.kind,
      name: locality.name,
      slug: locality.slug,
      latitude: locality.latitude,
      longitude: locality.longitude,
    });
  }

  const existingFees = await db.select().from(feeRules);
  if (existingFees.length === 0) {
    await db.insert(feeRules).values({ ...TZ_FEE_RULE, validFrom: new Date() });
  }

  for (const account of LEDGER_ACCOUNTS) {
    for (const currency of ['TZS', 'KES', 'UGX', 'RWF'] as const) {
      const code = `${account.code}_${currency.toLowerCase()}`;
      const existing = await db
        .select()
        .from(ledgerAccounts)
        .where(eq(ledgerAccounts.code, code));
      if (existing.length === 0) {
        await db.insert(ledgerAccounts).values({ code, name: `${account.name} (${currency})`, kind: account.kind, currency });
      }
    }
  }

  for (const flag of FEATURE_FLAGS_SEED) {
    const existing = await db.select().from(featureFlags).where(eq(featureFlags.key, flag.key));
    if (existing.length === 0) {
      await db.insert(featureFlags).values({ ...flag, owner: 'platform', reviewBy: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) });
    }
  }
}
