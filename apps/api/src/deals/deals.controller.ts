import { Body, Controller, Get, Param, Post, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { parseBody } from '../common/validation.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { DealsService } from './deals.service.js';

const submitSchema = z.object({
  amountMinor: z.string().regex(/^\d+$/),
  currency: z.string().length(3),
  terms: z.record(z.unknown()).optional(),
  expiresAt: z.string().datetime().optional(),
});

const respondSchema = z.object({
  response: z.enum(['accepted', 'rejected', 'countered']),
  counterAmountMinor: z.string().regex(/^\d+$/).optional(),
  counterCurrency: z.string().length(3).optional(),
});

const dealTransitionSchema = z.object({
  toStatus: z.enum([
    'negotiating', 'accepted', 'due_diligence', 'agreement_preparation',
    'reported_completed', 'cancelled', 'disputed',
  ]),
  notes: z.string().max(2000).optional(),
});

@ApiTags('deals')
@ApiBearerAuth()
@Controller()
export class DealsController {
  constructor(@Inject(DealsService) private readonly deals: DealsService) {}

  @Post('enquiries/:id/offers')
  submit(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.deals.submitNegotiationOffer(principal, id, parseBody(submitSchema, body));
  }

  @Get('enquiries/:id/offers')
  list(@Param('id') id: string) {
    return this.deals.listEnquiryOffers(id);
  }

  @Post('negotiation-offers/:id/respond')
  respond(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(respondSchema, body);
    return this.deals.respondToOffer(
      principal,
      id,
      input.response,
      input.counterAmountMinor,
      input.counterCurrency,
    );
  }

  @Get('deals/:id')
  get(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.deals.getDealForPrincipal(principal, id);
  }

  @Post('deals/:id/events')
  transition(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(dealTransitionSchema, body);
    return this.deals.transitionDeal(principal, id, input.toStatus, input.notes);
  }

  @Get('me/deals')
  mine(@CurrentPrincipal() principal: Principal) {
    return this.deals.listDealsForUser(principal);
  }
}
