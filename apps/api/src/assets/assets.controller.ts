import { Body, Controller, Get, Param, Post, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { parseBody } from '../common/validation.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { AssetsService } from './assets.service.js';

const createAssetSchema = z.object({
  type: z.enum(['accommodation_unit', 'property', 'land_parcel', 'vehicle', 'equipment', 'other']),
  countryCode: z.string().length(2).optional(),
  localityId: z.string().uuid().optional(),
  parentAssetId: z.string().uuid().optional(),
  partyRole: z.enum(['owner', 'manager', 'agent', 'authorized_advertiser']).optional(),
  details: z.record(z.unknown()).optional(),
});

const linkPartySchema = z.object({
  partyId: z.string().uuid(),
  role: z.enum(['owner', 'manager', 'agent', 'authorized_advertiser']),
});

@ApiTags('assets')
@ApiBearerAuth()
@Controller()
export class AssetsController {
  constructor(@Inject(AssetsService) private readonly assets: AssetsService) {}

  @Post('organizations/:partyId/assets')
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('partyId') partyId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(createAssetSchema, body);
    return this.assets.createAsset(principal, partyId, input);
  }

  @Get('organizations/:partyId/assets')
  list(@CurrentPrincipal() principal: Principal, @Param('partyId') partyId: string) {
    return this.assets.listAssetsForParty(principal, partyId);
  }

  @Get('assets/:id')
  get(@Param('id') id: string) {
    return this.assets.getAsset(id);
  }

  @Post('assets/:id/parties')
  linkParty(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(linkPartySchema, body);
    return this.assets.linkParty(principal, id, input.partyId, input.role);
  }
}
