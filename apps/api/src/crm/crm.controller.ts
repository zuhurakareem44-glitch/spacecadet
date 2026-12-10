import { Body, Controller, Get, Param, Post, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { parseBody } from '../common/validation.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { CrmService } from './crm.service.js';

const enquirySchema = z.object({ message: z.string().max(2000).optional() });
const statusSchema = z.object({
  status: z.enum([
    'new', 'awaiting_seller', 'responded', 'viewing_scheduled', 'negotiating',
    'deal_accepted', 'closed_won', 'closed_lost', 'spam',
  ]),
});
const messageSchema = z.object({ body: z.string().min(1).max(5000) });
const viewingSchema = z.object({
  proposedStartAt: z.string().datetime(),
  meetingKind: z.enum(['in_person', 'remote']).optional(),
  notes: z.string().max(1000).optional(),
});
const viewingTransitionSchema = z.object({
  status: z.enum(['proposed', 'confirmed', 'rescheduled', 'cancelled', 'completed', 'no_show']),
});

@ApiTags('crm')
@ApiBearerAuth()
@Controller()
export class CrmController {
  constructor(@Inject(CrmService) private readonly crm: CrmService) {}

  @Post('offers/:offerId/enquiries')
  createEnquiry(
    @CurrentPrincipal() principal: Principal,
    @Param('offerId') offerId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(enquirySchema, body ?? {});
    return this.crm.createEnquiry(principal, offerId, input.message);
  }

  @Get('seller/enquiries')
  sellerEnquiries(@CurrentPrincipal() principal: Principal) {
    const partyId = principal.memberships.find((m) => m.status === 'active')?.partyId;
    if (!partyId) return [];
    return this.crm.listSellerEnquiries(principal, partyId);
  }

  @Get('me/enquiries')
  myEnquiries(@CurrentPrincipal() principal: Principal) {
    return this.crm.listCustomerEnquiries(principal);
  }

  @Post('enquiries/:id/status')
  enquiryStatus(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(statusSchema, body);
    return this.crm.transitionEnquiry(principal, id, input.status);
  }

  @Get('conversations')
  conversations(@CurrentPrincipal() principal: Principal) {
    return this.crm.listConversations(principal);
  }

  @Get('conversations/:id/messages')
  messages(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.crm.listMessages(principal, id);
  }

  @Post('conversations/:id/messages')
  sendMessage(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(messageSchema, body);
    return this.crm.sendMessage(principal, id, input.body);
  }

  @Post('enquiries/:id/viewings')
  requestViewing(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.crm.requestViewing(principal, id, parseBody(viewingSchema, body));
  }

  @Post('viewings/:id/status')
  viewingStatus(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(viewingTransitionSchema, body);
    return this.crm.transitionViewing(principal, id, input.status);
  }
}
