/**
 * Global exception filter (SPEC §8.6): standardized error bodies with
 * machine-readable codes and correlation IDs. Domain errors (invalid
 * transitions, conflicts) surface as 409; unknown errors are sanitized 500s.
 */
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { InvalidTransitionError } from '@spacecadet/domain';
import { ApiError } from './errors.js';
import { correlationId } from './http.js';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const corr = correlationId(req);

    let status = 500;
    let code = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred';

    if (exception instanceof ApiError) {
      status = exception.status;
      code = exception.code;
      message = exception.message;
    } else if (exception instanceof InvalidTransitionError) {
      status = 409;
      code = 'INVALID_STATE_TRANSITION';
      message = exception.message;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null && 'code' in body) {
        code = String((body as { code: unknown }).code);
        message = String((body as { message?: unknown }).message ?? exception.message);
      } else {
        code = status === 404 ? 'NOT_FOUND' : status === 400 ? 'VALIDATION_ERROR' : 'HTTP_ERROR';
        message = exception.message;
      }
    } else if (exception instanceof Error) {
      // Domain guard messages (e.g. booking conflict) are safe to surface.
      if (/already has an active reservation|does not balance|refundable|not published/i.test(exception.message)) {
        status = 409;
        code = 'CONFLICT';
        message = exception.message;
      } else {
        message = exception.message;
      }
    }

    if (status >= 500) {
      process.stderr.write(
        `[api] ${status} ${code} corr=${corr} ${exception instanceof Error ? exception.stack ?? exception.message : String(exception)}\n`,
      );
    }

    res.status(status).json({
      error: { code, message, correlationId: corr },
      correlationId: corr,
    });
  }
}
