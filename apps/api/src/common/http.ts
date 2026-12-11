/**
 * Request-context helpers: correlation IDs (§16.1 structured logging),
 * idempotency keys (PAY-006), cursor/offset pagination (§8.6).
 */
import { randomUUID } from 'node:crypto';
import type { Request } from 'express';

export function correlationId(req: Request): string {
  const existing = req.headers['x-correlation-id'];
  return typeof existing === 'string' && existing.length > 0 ? existing : randomUUID();
}

export function idempotencyKey(req: Request): string | undefined {
  const value = req.headers['idempotency-key'];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function clientIp(req: Request): string | undefined {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) return forwarded.split(',')[0]?.trim();
  return req.ip;
}

export interface PageParams {
  readonly limit: number;
  readonly offset: number;
}

export function pageParams(query: Record<string, unknown>, maxLimit = 100): PageParams {
  const rawLimit = Number(query['limit'] ?? 20);
  const rawOffset = Number(query['offset'] ?? 0);
  const cap = Number.isFinite(maxLimit) ? Math.max(1, Math.trunc(maxLimit)) : 100;
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), cap) : 20;
  const offset = Number.isFinite(rawOffset) ? Math.max(Math.trunc(rawOffset), 0) : 0;
  return { limit, offset };
}

export function pageMeta(total: number, params: PageParams) {
  return {
    total,
    limit: params.limit,
    offset: params.offset,
    hasMore: params.offset + params.limit < total,
  };
}
