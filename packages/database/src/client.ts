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
    const pool = new Pool({ connectionString: url, max: 10 });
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
