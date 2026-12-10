import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Principal } from './auth.types.js';

export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Principal => {
    const req = ctx.switchToHttp().getRequest<{ principal?: Principal }>();
    return req.principal as Principal;
  },
);
