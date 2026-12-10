import { Body, Controller, Get, Param, Post, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { errors } from '../common/errors.js';
import { parseBody } from '../common/validation.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { VerificationService } from './verification.service.js';

const createCaseSchema = z.object({
  subject: z.enum(['identity', 'organization', 'seller_authority', 'asset_evidence', 'physical_inspection']),
  userId: z.string().uuid().optional(),
  partyId: z.string().uuid().optional(),
  assetId: z.string().uuid().optional(),
  listingId: z.string().uuid().optional(),
  countryCode: z.string().length(2).optional(),
});

const evidenceSchema = z.object({
  objectKey: z.string().min(1),
  evidenceType: z.string().min(1),
  sensitivity: z.string().optional(),
});

const decideSchema = z.object({
  outcome: z.enum([
    'identity_checked', 'organization_checked', 'seller_authority_reviewed',
    'location_visited', 'document_reviewed', 'inspection_completed',
  ]),
  scopeDescription: z.string().min(1).max(1000),
  validTo: z.string().datetime().optional(),
});

const accessSchema = z.object({ purpose: z.string().max(100).optional() }).optional();

@ApiTags('verification')
@ApiBearerAuth()
@Controller('verification')
export class VerificationController {
  constructor(@Inject(VerificationService) private readonly verification: VerificationService) {}

  @Post('cases')
  create(@CurrentPrincipal() principal: Principal, @Body() body: unknown) {
    return this.verification.createCase(principal, parseBody(createCaseSchema, body));
  }

  @Get('cases')
  list(@CurrentPrincipal() principal: Principal) {
    // Queue listing is reviewer/admin work (Directive §6); claimants use
    // GET /cases/:id for their own case.
    const allowed =
      principal.staffRoles.includes('verification_reviewer') ||
      principal.staffRoles.includes('platform_administrator');
    if (!allowed) {
      throw errors.forbidden('Verification queue requires reviewer access');
    }
    return this.verification.listCases();
  }

  @Get('cases/:id')
  get(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.verification.getCaseForPrincipal(principal, id);
  }

  @Post('cases/:id/evidence')
  addEvidence(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.verification.addEvidence(principal, id, parseBody(evidenceSchema, body));
  }

  @Post('evidence/:id/access')
  access(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(accessSchema, body ?? {});
    return this.verification.accessEvidence(principal, id, input?.purpose ?? 'review');
  }

  @Post('cases/:id/decide')
  decide(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.verification.decide(principal, id, parseBody(decideSchema, body));
  }
}
