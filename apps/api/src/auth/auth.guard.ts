/**
 * Authentication guard. Public routes (discovery) skip it via @Public();
 * everything else requires a valid principal — resolved server-side, never
 * trusted from client claims (SPEC §3.2, §8.6).
 */
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { errors } from '../common/errors.js';
import { AuthService } from './auth.service.js';
import type { Principal } from './auth.types.js';

export const PUBLIC_ROUTE = 'spacecadet:public';
export const STAFF_ONLY = 'spacecadet:staff_only';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { principal?: Principal }>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
      context.getHandler(),
      context.getClass(),
    ]);
    const header = req.headers['authorization'];
    const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : undefined;
    const principal = token ? await this.auth.resolvePrincipal(token) : null;
    if (principal) {
      req.principal = principal;
      return true;
    }
    if (isPublic) return true;
    throw errors.unauthorized();
  }
}
