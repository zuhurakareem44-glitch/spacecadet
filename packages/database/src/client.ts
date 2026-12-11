/**
 * Database client factory.
 *
 * - Production/staging: Neon PostgreSQL via `DATABASE_URL` (pooled runtime
 *   connection; migrations use `DIRECT_URL`). One authoritative gate per
 *   deployment path (SPEC §14.5).
 * - Local dev/test without `DATABASE_URL`: embedded PGlite Postgres so the
 *   full app runs with zero external accounts. Refused in production.
 */
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { Pool } from 'pg';
import * as schema from './schema/index.js';

export type SpaceCadetDb = NodePgDatabase<typeof schema> | PgliteDatabase<typeof schema>;

/**
 * Transaction-scoped handle. Services use this inside `db.transaction(...)`
 * callbacks so both drivers type-check without union-call gymnastics.
 */
export type SpaceCadetTx = (
  | Parameters<Parameters<NodePgDatabase<typeof schema>['transaction']>[0]>[0]
  | Parameters<Parameters<PgliteDatabase<typeof schema>['transaction']>[0]>[0]
);

export interface DbHandle {
  readonly db: SpaceCadetDb;
  readonly kind: 'postgres' | 'pglite';
  close(): Promise<void>;
}

/**
 * Neon-safe pool options.
 * - Neon requires TLS. `sslmode=require` in the connection string is honoured
 *   by pg, but newer pg versions map it to TLS without CA verification; pass
 *   an explicit ssl config with rejectUnauthorized so TLS is always verified.
 *   Skipped only when the URL explicitly opts out (sslmode=disable) or the
 *   host is local (PGlite-adjacent test containers).
 * - Pooler endpoints (-pooler host) multiplex many clients onto few computes:
 *   keep our side small (default 5) so serverless spikes don't exhaust it.
 * - keepAlive + a long idleTimeout keep the TCP connection warm across Neon
 *   compute suspends (the pooler transparently wakes the compute on query).
 */
function poolOptions(url: string) {
  const isNeon = /\.neon\.tech(:\d+)?([/?#]|$)/.test(url);
  const sslDisabled = /[?&]sslmode=disable\b/.test(url);
  const isLocal = /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(url);
  const useSsl = !sslDisabled && !isLocal && (isNeon || process.env['DB_SSL'] === 'true');
  const pooled = url.includes('-pooler.');
  const envMax = Number(process.env['DB_POOL_MAX']);
  const max = Number.isFinite(envMax) && envMax > 0 ? envMax : pooled ? 5 : 10;
  return {
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
    application_name: 'spacecadet',
    ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {}),
  };
}

export async function createDb(databaseUrl?: string): Promise<DbHandle> {
  const url = databaseUrl ?? process.env['DATABASE_URL'];
  if (url) {
    const pool = new Pool({ connectionString: url, ...poolOptions(url) });
    pool.on('error', () => {
      // Idle-client errors are surfaced by pg at query time; log once here
      // so a dead backend is visible in logs without crashing the process.
      process.stderr.write('pg pool error (idle client)\n');
    });
    return { db: drizzle(pool, { schema }), kind: 'postgres', close: () => pool.end() };
  }
  if (process.env['NODE_ENV'] === 'production') {
    throw new Error(
      'DATABASE_URL is required in production. The embedded in-process database is a local/dev convenience only.',
    );
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const client = new PGlite();
  return {
    db: drizzlePglite(client, { schema }),
    kind: 'pglite',
    close: async () => {
      await client.close();
    },
  };
}
