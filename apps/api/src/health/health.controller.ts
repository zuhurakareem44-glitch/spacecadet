import { Controller, Get, Inject, InternalServerErrorException } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { SpaceCadetDb } from '@spacecadet/database';
import { Public } from '../common/public.decorator.js';
import { DB_HANDLE } from '../database/database.module.js';

/**
 * Liveness + DB readiness probe for Render health checks.
 * Actually round-trips the database (SELECT 1) instead of returning a
 * canned "ok" — a Neon outage must surface as a failed health check,
 * not a green light. Throws 500 (never fake-ok) when the DB is unreachable;
 * the exception filter formats it consistently.
 */
@Controller('health')
export class HealthController {
  constructor(@Inject(DB_HANDLE) private readonly db: SpaceCadetDb) {}

  @Get()
  @Public()
  async check() {
    try {
      await this.db.execute(sql`select 1`);
    } catch {
      throw new InternalServerErrorException('Database unreachable');
    }
    return {
      status: 'ok',
      service: 'spacecadet-api',
      version: '0.1.0',
      database: 'connected',
      timestamp: new Date().toISOString(),
    };
  }
}
