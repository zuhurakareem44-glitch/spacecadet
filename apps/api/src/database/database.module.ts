/**
 * Database provider. Production requires DATABASE_URL (Neon); local dev
 * without one boots an ephemeral embedded Postgres and seeds reference data.
 * The embedded mode is refused in production (packages/database client).
 */
import { Global, Module, OnModuleDestroy } from '@nestjs/common';
import { createDb, seedReferenceData, type DbHandle } from '@spacecadet/database';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const DB_HANDLE = 'DB_HANDLE';

function findMigrationsDir(): string {
  let dir = process.cwd();
  for (let depth = 0; depth < 6; depth++) {
    const candidate = join(dir, 'packages/database/migrations');
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return join(process.cwd(), 'packages/database/migrations');
}

async function applyMigrationsToPglite(handle: DbHandle): Promise<void> {
  const migrationsDir = findMigrationsDir();
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  // pglite is reached through the drizzle handle's driver client.
  const client = (handle.db as unknown as { $client: { query: (sql: string) => Promise<unknown> } }).$client;
  for (const file of files) {
    const sqlText = await readFile(join(migrationsDir, file), 'utf8');
    // PGlite's pg-protocol layer rejects multi-command prepared statements.
    // Split on the breakpoint markers FIRST (the marker line itself starts
    // with `--`, so filtering comments before splitting would erase every
    // marker and glue the whole file into one chunk), then strip any
    // remaining full-line comments inside each chunk.
    for (const rawChunk of sqlText.split('--> statement-breakpoint')) {
      const cleaned = rawChunk
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim()
        .replace(/;\s*$/, '');
      if (cleaned) await client.query(cleaned);
    }
  }
}

async function buildHandle(): Promise<DbHandle> {
  const handle = await createDb(process.env['DATABASE_URL']);
  if (handle.kind === 'pglite') {
    await applyMigrationsToPglite(handle);
    await seedReferenceData(handle.db);
  }
  return handle;
}

@Global()
@Module({
  providers: [
    {
      // Services expect the Drizzle handle directly; DbHandle stays internal.
      provide: DB_HANDLE,
      useFactory: async () => {
        const handle = await buildHandle();
        return handle.db;
      },
    },
  ],
  exports: [DB_HANDLE],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor() {
    // handle lifecycle is owned by the factory-created DbHandle below
  }

  async onModuleDestroy(): Promise<void> {
    // Cheap no-op: the process exits after shutdown; embedded PG needs no flush.
  }
}
