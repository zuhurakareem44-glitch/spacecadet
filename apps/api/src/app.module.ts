/**
 * SpaceCadet API — modular monolith (SPEC §8.1, §8.5).
 * One deployable NestJS app; modules own their rules. Because services take
 * the Drizzle handle as a plain constructor dependency (shared with tests),
 * each is registered through a factory that resolves DB_HANDLE.
 */
import { Module } from '@nestjs/common';
import type { SpaceCadetDb } from '@spacecadet/database';
import { DatabaseModule, DB_HANDLE } from './database/database.module.js';
import { RateLimiter } from './common/rate-limit.js';
import { AuditService } from './audit/audit.service.js';
import { AuthService } from './auth/auth.service.js';
import { AuthorizationService } from './auth/authorization.service.js';
import { AuthController } from './auth/auth.controller.js';
import { PartiesService } from './parties/parties.service.js';
import { PartiesController } from './parties/parties.controller.js';
import { AssetsService } from './assets/assets.service.js';
import { AssetsController } from './assets/assets.controller.js';
import { ListingsService } from './listings/listings.service.js';
import { ListingsController } from './listings/listings.controller.js';
import { DiscoveryService } from './discovery/discovery.service.js';
import { DiscoveryController } from './discovery/discovery.controller.js';
import { CrmService } from './crm/crm.service.js';
import { CrmController } from './crm/crm.controller.js';
import { MessagingService } from './messaging/messaging.service.js';
import { MessagingController } from './messaging/messaging.controller.js';
import { DealsService } from './deals/deals.service.js';
import { DealsController } from './deals/deals.controller.js';
import { BookingsService } from './bookings/bookings.service.js';
import { BookingsController } from './bookings/bookings.controller.js';
import { PaymentsService } from './payments/payments.service.js';
import { PaymentsController } from './payments/payments.controller.js';
import { VerificationService } from './verification/verification.service.js';
import { VerificationController } from './verification/verification.controller.js';
import { ReviewsService } from './reviews/reviews.service.js';
import { ReviewsController } from './reviews/reviews.controller.js';
import { OpsController } from './ops/ops.controller.js';
import { HealthController } from './health/health.controller.js';
import { DemoController } from './demo/demo.controller.js';
import { AccountService } from './account/account.service.js';
import { AccountController } from './account/account.controller.js';

@Module({
  imports: [DatabaseModule],
  controllers: [
    AuthController,
    PartiesController,
    AssetsController,
    ListingsController,
    DiscoveryController,
    CrmController,
    MessagingController,
    DealsController,
    BookingsController,
    PaymentsController,
    VerificationController,
    ReviewsController,
    OpsController,
    HealthController,
    DemoController,
    AccountController,
  ],
  providers: [
    {
      provide: RateLimiter,
      useFactory: () => new RateLimiter(),
    },
    {
      provide: AuditService,
      useFactory: (db: SpaceCadetDb) => new AuditService(db),
      inject: [DB_HANDLE],
    },
    {
      provide: AuthService,
      useFactory: (db: SpaceCadetDb) => new AuthService(db),
      inject: [DB_HANDLE],
    },
    {
      provide: AuthorizationService,
      useFactory: (audit: AuditService) => new AuthorizationService(audit),
      inject: [AuditService],
    },
    {
      provide: PartiesService,
      useFactory: (db: SpaceCadetDb, audit: AuditService) => new PartiesService(db, audit),
      inject: [DB_HANDLE, AuditService],
    },
    {
      provide: AssetsService,
      useFactory: (db: SpaceCadetDb, audit: AuditService) => new AssetsService(db, audit),
      inject: [DB_HANDLE, AuditService],
    },
    {
      provide: ListingsService,
      useFactory: (db: SpaceCadetDb, audit: AuditService, authz: AuthorizationService, assets: AssetsService, auth: AuthService) =>
        new ListingsService(db, audit, authz, assets, auth),
      inject: [DB_HANDLE, AuditService, AuthorizationService, AssetsService, AuthService],
    },
    {
      provide: DiscoveryService,
      useFactory: (db: SpaceCadetDb) => new DiscoveryService(db),
      inject: [DB_HANDLE],
    },
    {
      provide: CrmService,
      useFactory: (db: SpaceCadetDb, audit: AuditService) => new CrmService(db, audit),
      inject: [DB_HANDLE, AuditService],
    },
    {
      provide: MessagingService,
      useFactory: (db: SpaceCadetDb, audit: AuditService, limiter: RateLimiter) =>
        new MessagingService(db, audit, limiter),
      inject: [DB_HANDLE, AuditService, RateLimiter],
    },
    {
      provide: DealsService,
      useFactory: (db: SpaceCadetDb, audit: AuditService) => new DealsService(db, audit),
      inject: [DB_HANDLE, AuditService],
    },
    {
      provide: BookingsService,
      useFactory: (db: SpaceCadetDb, audit: AuditService) => new BookingsService(db, audit),
      inject: [DB_HANDLE, AuditService],
    },
    {
      provide: PaymentsService,
      useFactory: (db: SpaceCadetDb, audit: AuditService) => new PaymentsService(db, audit),
      inject: [DB_HANDLE, AuditService],
    },
    {
      provide: VerificationService,
      useFactory: (db: SpaceCadetDb, audit: AuditService, authz: AuthorizationService) =>
        new VerificationService(db, audit, authz),
      inject: [DB_HANDLE, AuditService, AuthorizationService],
    },
    {
      provide: ReviewsService,
      useFactory: (db: SpaceCadetDb, audit: AuditService) => new ReviewsService(db, audit),
      inject: [DB_HANDLE, AuditService],
    },
    {
      provide: AccountService,
      useFactory: (db: SpaceCadetDb, audit: AuditService, auth: AuthService, authz: AuthorizationService) =>
        new AccountService(db, audit, auth, authz),
      inject: [DB_HANDLE, AuditService, AuthService, AuthorizationService],
    },
  ],
})
export class AppModule {}
