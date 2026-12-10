import { defineConfig } from 'drizzle-kit';

/**
 * Reviewed migrations only (SPEC §14.5): never auto-sync a production schema.
 * `db:generate` produces SQL files a human reviews before `db:migrate` runs them.
 */
export default defineConfig({
  schema: './src/schema/index.ts',
  out: './migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env['DIRECT_URL'] ?? process.env['DATABASE_URL'] ?? '',
  },
});
