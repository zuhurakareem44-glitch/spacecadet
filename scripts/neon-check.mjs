/**
 * Quick Neon sanity probe: load .env.local, count catalogue rows, list users,
 * verify a seeded listing + its approved media.
 * Run from packages/database so drizzle-orm resolves (pnpm isolated store):
 *   node ../../scripts/neon-check.mjs     (cwd: packages/database)
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
for (const file of [join(root, '.env.local'), join(root, '.env')]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim();
  }
  break;
}

const { createDb } = await import(new URL('../packages/database/dist/index.js', import.meta.url).href);
const { sql } = await import(new URL('./node_modules/drizzle-orm/index.js', `file:///${join(root, 'packages', 'database')}/`).href).catch(
  () => import('drizzle-orm'),
);

const handle = await createDb(process.env['DATABASE_URL'] ?? process.env['DIRECT_URL']);
const db = handle.db;
const q = async (label, query) => {
  const rows = await db.execute(sql.raw(query));
  console.log(`\n== ${label} ==`);
  console.table(rows.rows ?? rows);
};
await q('countries', 'select code, name, is_active from countries order by code');
await q('areas+localities', 'select (select count(*) from administrative_areas) as areas, (select count(*) from localities) as localities');
await q('users', 'select id, email, status from users order by email');
await q('listings by status', 'select status, count(*)::int as n from listings group by status order by status');
await q(
  'catalogue listings',
  "select l.slug, l.category_slug, l.status, (select count(*) from listing_media m where m.listing_id = l.id) as media, (select count(*) from listing_media m where m.listing_id = l.id and m.moderation_state='approved') as approved from listings l where l.slug in ('lake-view-executive-apartment','rock-city-boutique-guesthouse','kitangiri-family-home','nyamagana-modern-flat','city-centre-office-suite','igoma-residential-plot','kirumba-ac-acreage','toyota-rav4-2019','land-cruiser-prado','jcb-3cx-backhoe','kubota-tractor-m7060') order by l.slug",
);
await q('orphan assets (failed partial seeds)', "select count(*)::int as n from assets a where not exists (select 1 from listings l where l.asset_id = a.id)");
await handle.close();
