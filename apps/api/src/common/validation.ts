/**
 * Boundary validation with zod (SPEC §8.6: validate all external input).
 * Schemas are exported so the OpenAPI DTOs and tests share one definition.
 */
import { z } from 'zod';
import { errors } from './errors.js';

export function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const first = result.error.issues[0];
    throw errors.validation(
      first ? `${first.path.join('.') || 'body'}: ${first.message}` : 'Invalid request body',
    );
  }
  return result.data;
}

export const uuidParam = z.string().uuid({ message: 'Expected a UUID identifier' });

export const moneyString = z
  .string()
  .regex(/^\d+(\.\d+)?$/, 'Amount must be a non-negative decimal string')
  .transform((v) => v);

export const paginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});
