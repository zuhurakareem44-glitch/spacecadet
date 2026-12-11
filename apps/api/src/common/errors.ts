/**
 * Standardized API errors (SPEC §8.6): machine-readable codes, user-safe
 * messages, correlation IDs. Internal details never leak to clients.
 */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const errors = {
  validation: (message: string) =>
    new BadRequestException({ code: 'VALIDATION_ERROR', message }),
  unauthorized: () => new ApiError(401, 'UNAUTHENTICATED', 'Authentication required'),
  forbidden: (message = 'You do not have permission to perform this action') =>
    new ForbiddenException({ code: 'FORBIDDEN', message }),
  notFound: (resource = 'Resource') =>
    new NotFoundException({ code: 'NOT_FOUND', message: `${resource} not found` }),
  conflict: (code: string, message: string) =>
    new ConflictException({ code, message }),
  unavailable: (message = 'temporarily unavailable') =>
    new ServiceUnavailableException({ code: 'UNAVAILABLE', message }),
  tooManyRequests: (retryAfterSeconds = 60) =>
    new ApiError(429, 'RATE_LIMITED', 'Too many requests — please slow down and retry shortly'),
};

export function errorBody(code: string, message: string, correlationId: string) {
  return {
    error: {
      code,
      message,
      correlationId,
    },
  };
}
