/**
 * SpaceCadet API entrypoint (SPEC §8.4/§8.6).
 * - Global prefix /api/v1 (single convention, applied consistently).
 * - OpenAPI published at /api/v1/docs (contract for web + mobile clients).
 * - Raw-body capture preserved for webhook signature verification (PAY-003).
 * - AuthGuard applied globally; @Public() opts out for discovery/health.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { AuthGuard } from './auth/auth.guard.js';
import { AuthService } from './auth/auth.service.js';
import { Reflector } from '@nestjs/core';
import { ApiExceptionFilter } from './common/exception.filter.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });

  // CORS: explicit origins from CORS_ORIGINS (comma-separated, Render env)
  // PLUS any https://*.vercel.app deployment. Vercel hands out a new
  // immutable subdomain per deploy and renames the production alias
  // (spacecadet.vercel.app → spacecadet-reg-a939 → spacecadet-sigma …);
  // an exact-match allowlist went stale each rename and silently blocked
  // every browser write (register/login) from the live site while
  // server-side calls kept working. Credentialed CORS cannot use "*", so
  // we reflect only allowlisted origins; non-browser clients (no Origin)
  // are unaffected. Tighten once a custom domain is attached by setting
  // CORS_STRICT_VERCEL=false or a narrower CORS_ORIGINS.
  const corsOrigins = (process.env['CORS_ORIGINS'] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const defaultOrigins = ['http://localhost:3000', 'http://127.0.0.1:3000'];
  const allowVercelPreviews = process.env['CORS_ALLOW_VERCEL_PREVIEWS'] !== 'false';
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin) return callback(null, true);
      if (corsOrigins.includes(origin) || defaultOrigins.includes(origin)) {
        return callback(null, true);
      }
      if (allowVercelPreviews) {
        try {
          const url = new URL(origin);
          if (
            url.protocol === 'https:' &&
            (url.hostname.endsWith('.vercel.app') || url.hostname === 'vercel.app')
          ) {
            return callback(null, true);
          }
        } catch {
          /* malformed Origin — fall through to deny */
        }
      }
      return callback(null, false);
    },
    credentials: true,
  });

  // Security headers + body limits (Directive §9). JSON APIs don't need
  // X-Frame (no clickjacking surface for JSON), but nosniff + no-store on
  // auth-adjacent responses is cheap insurance; bodies are capped.
  const expressApp = app.getHttpAdapter().getInstance() as {
    use: (fn: (req: unknown, res: Record<string, (n: string, v: string) => void>, next: () => void) => void) => void;
  };
  expressApp.use((_req: unknown, res: Record<string, (n: string, v: string) => void>, next: () => void) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Frame-Options', 'DENY');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.useBodyParser('json', { limit: '1mb' });
  app.useBodyParser('urlencoded', { limit: '64kb', extended: true });

  app.setGlobalPrefix('api/v1');

  const config = new DocumentBuilder()
    .setTitle('SpaceCadet API')
    .setDescription(
      'Regional asset marketplace: accommodation, property, land, vehicles, equipment. ' +
      'Managed bookings vs enquiry/deal facilitation per offer transaction mode (SPEC §4.3).',
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .addTag('discovery', 'Public marketplace search')
    .addTag('identity', 'Accounts and sessions')
    .addTag('organizations', 'Parties, memberships, roles')
    .addTag('assets', 'Asset registry')
    .addTag('listings', 'Listings, offers, publication lifecycle')
    .addTag('crm', 'Enquiries, conversations, viewings')
    .addTag('deals', 'Negotiation offers and deal records')
    .addTag('bookings', 'Availability, holds, booking lifecycle')
    .addTag('payments', 'Payment intents, webhooks, refunds, ledger')
    .addTag('verification', 'Trust & verification cases')
    .addTag('reviews', 'Transaction reviews')
    .addTag('operations', 'Staff operations workspace')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/v1/docs', app, document);

  const reflector = app.get(Reflector);
  const authService = app.get(AuthService);
  app.useGlobalGuards(new AuthGuard(authService, reflector));
  app.useGlobalFilters(new ApiExceptionFilter());

  const port = Number(process.env['PORT'] ?? 4000);
  await app.listen(port);
  process.stdout.write(`SpaceCadet API listening on :${port} — OpenAPI at /api/v1/docs\n`);
}

bootstrap().catch((error: unknown) => {
  process.stderr.write(`Fatal: ${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exit(1);
});
