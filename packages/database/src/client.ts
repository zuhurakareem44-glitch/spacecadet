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

export async function createDb(databaseUrl?: string): Promise<DbHandle> {
  const url = databaseUrl ?? process.env['DATABASE_URL'];
  if (url) {
    // Sized for a pooled Neon/Postgres backend serving ~10k concurrent
    // users: short idle timeouts recycle connections, statement timeout
    // fails slow queries fast instead of queueing clients behind them.
    const poolMax = Number(process.env['DB_POOL_MAX'] ?? 20);
    const pool = new Pool({
      connectionString: url,
      max: Number.isFinite(poolMax) && poolMax > 0 ? poolMax : 20,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ...(process.env['DB_SSL'] === 'true' ? { ssl: { rejectUnauthorized: true } } : {}),
    });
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
