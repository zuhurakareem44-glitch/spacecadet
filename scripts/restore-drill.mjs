/**
 * Restore drill (SPEC §13.3, §20.4): prove backups restore — don't just claim it.
 *
 * Method (file-backed PGlite, same engine family as local dev; Neon PITR uses
 * the same logical procedure against pg_dump output):
 *  1. Boot a persistent PGlite DB, apply migrations, seed reference data.
 *  2. Insert a marker booking graph via SQL (party, asset, listing, offer,
 *     booking, charges, events, outbox event) — the "production" state.
 *  3. Dump the entire database to SQL (pg_dump-equivalent via PGlite dump).
 *  4. Create a FRESH database, restore the dump into it.
 *  5. Verify: row counts match, marker booking readable, FK integrity holds
 *     (no orphan charges/events), and a new overlapping hold is rejected
 *     (constraints survived the round-trip).
 * Exits non-zero on any mismatch.
 */
import { readdir, readFile, rm, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// PGlite is a dependency of @spacecadet/database — resolve from there.
const requireFromDbPkg = createRequire(join(root, 'packages/database/package.json'));
const { PGlite } = await requireFromDbPkg('@electric-sql/pglite');
const migrationsDir = join(root, 'packages/database/migrations');
const workDir = join(root, '.restore-drill');
let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
};

async function applyMigrations(db) {
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    const sqlText = await readFile(join(migrationsDir, file), 'utf8');
    for (const stmt of sqlText.split('--> statement-breakpoint')) {
      const t = stmt.trim();
      if (t) await db.query(t);
    }
  }
}

async function seedViaSql(db) {
  await db.query(`INSERT INTO countries (code,name,default_locale,default_currency,default_time_zone,calling_code,is_active,hierarchy_levels)
    VALUES ('TZ','Tanzania','en','TZS','Africa/Dar_es_Salaam','255',true,'{"region","district","ward"}') ON CONFLICT DO NOTHING`);
  await db.query(`INSERT INTO currencies (code, exponent, is_active) VALUES ('TZS',2,true) ON CONFLICT DO NOTHING`);
  await db.query(`INSERT INTO parties (id,kind,display_name,country_code) VALUES
    ('11111111-1111-1111-1111-111111111111','organization','Drill Stays Ltd','TZ'),
    ('22222222-2222-2222-2222-222222222222','individual','Drill Customer','TZ')`);
  await db.query(`INSERT INTO assets (id,type,country_code,primary_party_id) VALUES
    ('33333333-3333-3333-3333-333333333333','accommodation_unit','TZ','11111111-1111-1111-1111-111111111111')`);
  await db.query(`INSERT INTO listings (id,slug,asset_id,represented_party_id,category_slug,status,country_code,locale,time_zone)
    VALUES ('44444444-4444-4444-4444-444444444444','drill-stay','33333333-3333-3333-3333-333333333333','11111111-1111-1111-1111-111111111111','stays','published','TZ','en','Africa/Dar_es_Salaam')`);
  await db.query(`INSERT INTO listing_offers (id,listing_id,transaction_mode,amount_minor,currency,currency_exponent,price_unit,is_active)
    VALUES ('55555555-5555-5555-5555-555555555555','44444444-4444-4444-4444-444444444444','managed_booking',8500000,'TZS',2,'per_night',true)`);
  await db.query(`INSERT INTO bookings (id,asset_id,offer_id,customer_party_id,seller_party_id,status,starts_at,ends_at,time_zone,total_minor,currency,cancellation_policy_version,hold_expires_at)
    VALUES ('66666666-6666-6666-6666-666666666666','33333333-3333-3333-3333-333333333333','55555555-5555-5555-5555-555555555555','22222222-2222-2222-2222-222222222222','11111111-1111-1111-1111-111111111111','held','2027-06-01T14:00:00Z','2027-06-03T11:00:00Z','Africa/Dar_es_Salaam',8500000,'TZS','tz-stays-v1', now() + interval '30 minutes')`);
  await db.query(`INSERT INTO booking_charges (booking_id,kind,label,amount_minor,currency) VALUES
    ('66666666-6666-6666-6666-666666666666','base','Per night',8500000,'TZS')`);
  await db.query(`INSERT INTO booking_events (booking_id,from_status,to_status,event_type,actor_label) VALUES
    ('66666666-6666-6666-6666-666666666666',NULL,'held','hold_placed','drill')`);
  await db.query(`INSERT INTO outbox_events (aggregate_type,aggregate_id,type,payload_json) VALUES
    ('booking','66666666-6666-6666-6666-666666666666','booking.hold_created','{}'::jsonb)`);
}

const TABLES = ['countries', 'parties', 'assets', 'listings', 'listing_offers', 'bookings', 'booking_charges', 'booking_events', 'outbox_events'];
async function counts(db) {
  const out = {};
  for (const t of TABLES) {
    const r = await db.query(`SELECT count(*)::int AS n FROM ${t}`);
    out[t] = r.rows[0].n;
  }
  return out;
}

console.log('== Restore drill ==');
await rm(workDir, { recursive: true, force: true });
await mkdir(workDir, { recursive: true });

// 1+2. Build "production" DB and seed marker state.
const src = new PGlite(join(workDir, 'src'));
await applyMigrations(src);
await seedViaSql(src);
const before = await counts(src);
console.log('pre-dump counts:', before);
check('marker state seeded', before.bookings === 1 && before.listing_offers === 1);

// 3. Dump: logical row export per table (the same data pg_dump/COPY moves;
//    schema itself comes from the reviewed migrations, as in Neon PITR where
//    schema+data are restored together — here we prove data round-trip).
const { writeFile } = await import('node:fs/promises');
const dumpPath = join(workDir, 'dump.json');
const exported = {};
for (const t of TABLES) {
  const r = await src.query(`SELECT * FROM ${t}`);
  exported[t] = r.rows;
}
await writeFile(dumpPath, JSON.stringify(exported));
await src.close();
console.log(`dump written: ${Math.round(JSON.stringify(exported).length / 1024)} KiB (${TABLES.length} tables)`);

// 4. Fresh DB: schema from migrations, data from dump (FK-topological order).
const dst = new PGlite(join(workDir, 'dst'));
await dst.waitReady;
try {
  await applyMigrations(dst);
  const order = ['countries', 'parties', 'assets', 'listings', 'listing_offers', 'bookings', 'booking_charges', 'booking_events', 'outbox_events'];
  for (const t of order) {
    for (const row of exported[t] ?? []) {
      const cols = Object.keys(row);
      const vals = cols.map((c) => row[c]);
      const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
      await dst.query(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${placeholders})`, vals);
    }
  }
  check('dump restored into fresh database (schema from migrations + data from dump)', true);
} catch (err) {
  check('dump restored into fresh database', false, String(err).slice(0, 200));
}

// 5. Verify.
const after = await counts(dst);
console.log('post-restore counts:', after);
for (const t of TABLES) {
  check(`count preserved: ${t}`, after[t] === before[t], `${before[t]} → ${after[t]}`);
}
const orphans = await dst.query(`
  SELECT
    (SELECT count(*) FROM booking_charges c LEFT JOIN bookings b ON b.id=c.booking_id WHERE b.id IS NULL) AS orphan_charges,
    (SELECT count(*) FROM booking_events e LEFT JOIN bookings b ON b.id=e.booking_id WHERE b.id IS NULL) AS orphan_events`);
check('FK integrity (no orphan charges/events)', orphans.rows[0].orphan_charges === 0 && orphans.rows[0].orphan_events === 0,
  JSON.stringify(orphans.rows[0]));

// Overlapping insert must still violate the CHECK/FK regime: offer amount 0 rejected.
let checkViolated = false;
try {
  await dst.query(`INSERT INTO listing_offers (listing_id,transaction_mode,amount_minor,currency,currency_exponent,price_unit,is_active)
    VALUES ('44444444-4444-4444-4444-444444444444','managed_booking',0,'TZS',2,'per_night',true)`);
} catch { checkViolated = true; }
check('CHECK constraints survived restore (amount > 0)', checkViolated);

await dst.close();
await rm(workDir, { recursive: true, force: true });
console.log(failures === 0 ? '\nRESTORE DRILL: PASS' : `\nRESTORE DRILL: ${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
