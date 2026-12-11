import { Body, Controller, Get, Param, Patch, Post, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { parseBody } from '../common/validation.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { PartiesService } from './parties.service.js';

const createOrgSchema = z.object({
  legalName: z.string().min(1).max(200),
  countryCode: z.string().length(2).optional(),
  phone: z.string().optional(),
});

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(['owner', 'admin', 'listing_manager', 'booking_manager', 'finance_viewer', 'support_viewer', 'agent', 'member']),
});

const roleSchema = z.object({
  role: z.enum(['owner', 'admin', 'listing_manager', 'booking_manager', 'finance_viewer', 'support_viewer', 'agent', 'member']),
});

@ApiTags('organizations')
@ApiBearerAuth()
@Controller('organizations')
export class PartiesController {
  constructor(@Inject(PartiesService) private readonly parties: PartiesService) {}

  @Post()
  create(@CurrentPrincipal() principal: Principal, @Body() body: unknown) {
    const input = parseBody(createOrgSchema, body);
    return this.parties.createOrganization(principal, input);
  }

  @Get()
  list(@CurrentPrincipal() principal: Principal) {
    return this.parties.listMyOrganizations(principal);
  }

  @Get('me/personal')
  @ApiOperation({ summary: 'My individual party (list as yourself)' })
  personal(@CurrentPrincipal() principal: Principal) {
    return this.parties.myPersonalParty(principal);
  }

  @Post(':id/members')
  invite(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(inviteSchema, body);
    return this.parties.inviteMember(principal, id, input);
  }

  @Patch(':id/members/:memberId')
  updateRole(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(roleSchema, body);
    return this.parties.updateMemberRole(principal, id, memberId, input.role);
  }
}
