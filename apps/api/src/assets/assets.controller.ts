import { Body, Controller, Get, Param, Post, Inject, Optional } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { parseBody } from '../common/validation.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { AssetsService } from './assets.service.js';
import { RateLimiter } from '../common/rate-limit.js';
import { errors } from '../common/errors.js';

const boolOrTri = z.union([z.boolean(), z.enum(['yes', 'no', 'not_sure'])]);

const boolOrYesNo = z.union([z.boolean(), z.enum(['yes', 'no'])]);

const accommodationDetailsSchema = z.object({
  unitKind: z.string().max(60).optional(),
  guestCapacity: z.number().int().min(1).max(50).optional(),
  bedrooms: z.number().int().min(0).max(20).optional(),
  beds: z.number().int().min(0).max(40).optional(),
  bathrooms: z.number().int().min(0).max(20).optional(),
  toilets: z.number().int().min(0).max(20).optional(),
  ensuiteBathrooms: z.number().int().min(0).max(20).optional(),
  kitchenAccess: z.enum(['full_kitchen', 'kitchenette', 'shared_kitchen', 'none']).optional(),
  petsAllowed: boolOrYesNo.optional(),
  amenities: z.array(z.string().max(60)).max(30).optional(),
  houseRules: z.string().max(2000).optional(),
  checkInPolicy: z.string().max(500).optional(),
  checkOutPolicy: z.string().max(500).optional(),
  minStayNights: z.number().int().min(1).max(365).optional(),
  maxStayNights: z.number().int().min(1).max(365).optional(),
  floorAreaSqm: z.number().min(0).optional(),
  furnished: z.enum(['furnished', 'unfurnished', 'partially_furnished']).optional(),
  hasParking: boolOrTri.optional(),
  parkingSpaces: z.number().int().min(0).max(20).optional(),
  utilities: z.array(z.string().max(60)).max(20).optional(),
  securityFeatures: z.array(z.string().max(60)).max(20).optional(),
  condition: z.enum(['excellent', 'good', 'fair', 'needs_work']).optional(),
  availabilityNotes: z.string().max(2000).optional(),
  additionalChargesNotes: z.string().max(2000).optional(),
}).passthrough();

const propertyDetailsSchema = z.object({
  propertyKind: z.string().max(60).optional(),
  floorAreaSqm: z.number().min(0).optional(),
  plotAreaSqm: z.number().min(0).optional(),
  bedrooms: z.number().int().min(0).max(20).optional(),
  bathrooms: z.number().int().min(0).max(20).optional(),
  toilets: z.number().int().min(0).max(20).optional(),
  kitchens: z.number().int().min(0).max(10).optional(),
  floors: z.number().int().min(0).max(50).optional(),
  yearBuilt: z.number().int().min(1900).max(2100).optional(),
  builtInWardrobes: boolOrYesNo.optional(),
  waterHeater: boolOrYesNo.optional(),
  balconyOrTerrace: boolOrYesNo.optional(),
  sharedPool: boolOrYesNo.optional(),
  fittedKitchen: boolOrYesNo.optional(),
  servantQuarter: boolOrYesNo.optional(),
  petsAllowed: boolOrYesNo.optional(),
  availableFrom: z.string().max(200).optional(),
  condition: z.enum(['excellent', 'good', 'fair', 'needs_work']).optional(),
  furnished: z.enum(['furnished', 'unfurnished', 'partially_furnished']).optional(),
  hasParking: boolOrTri.optional(),
  parkingSpaces: z.number().int().min(0).max(100).optional(),
  amenities: z.array(z.string().max(60)).max(30).optional(),
  utilities: z.array(z.string().max(60)).max(20).optional(),
  securityFeatures: z.array(z.string().max(60)).max(20).optional(),
  additionalChargesNotes: z.string().max(2000).optional(),
  availabilityNotes: z.string().max(2000).optional(),
  termsNotes: z.string().max(2000).optional(),
}).passthrough();

const landDetailsSchema = z.object({
  landUseClaim: z.string().max(120).optional(),
  areaValue: z.number().min(0).optional(),
  areaUnit: z.enum(['sqm', 'hectare', 'acre']).optional(),
  areaSqmNormalized: z.number().min(0).optional(),
  hasRoadAccess: z.string().max(60).optional(),
  hasElectricity: z.enum(['on_plot', 'nearby', 'none', 'unknown']).optional(),
  hasWater: z.enum(['on_plot', 'nearby', 'none', 'unknown']).optional(),
  fenced: boolOrYesNo.optional(),
  titled: z.enum(['titled', 'right_of_occupancy', 'customary', 'unclear', 'unknown']).optional(),
  utilitiesNotes: z.string().max(2000).optional(),
  terrainNotes: z.string().max(2000).optional(),
  landType: z.string().max(60).optional(),
  plotReference: z.string().max(200).optional(),
  intendedUse: z.string().max(500).optional(),
  zoningNotes: z.string().max(2000).optional(),
  boundaryNotes: z.string().max(2000).optional(),
  coordinatesNote: z.string().max(500).optional(),
  documentationNotes: z.string().max(2000).optional(),
  saleOrLeaseTerms: z.string().max(2000).optional(),
}).passthrough();

const vehicleDetailsSchema = z.object({
  make: z.string().max(80).optional(),
  model: z.string().max(80).optional(),
  trim: z.string().max(80).optional(),
  year: z.number().int().min(1990).max(2030).optional(),
  bodyType: z.string().max(60).optional(),
  mileageKm: z.number().int().min(0).optional(),
  transmission: z.enum(['automatic', 'manual']).optional(),
  fuelEnergy: z.string().max(40).optional(),
  passengerCapacity: z.number().int().min(1).max(60).optional(),
  condition: z.enum(['excellent', 'good', 'fair', 'needs_work']).optional(),
  registrationStatus: z.string().max(60).optional(),
  vehicleCategory: z.string().max(60).optional(),
  engineCapacityCc: z.number().int().min(0).max(10000).optional(),
  insuranceStatus: z.string().max(60).optional(),
  rentalAvailability: z.string().max(2000).optional(),
  driverOptions: z.string().max(60).optional(),
  rentalConditionsNotes: z.string().max(2000).optional(),
  drivetrain: z.enum(['fwd', 'rwd', 'awd', '4wd']).optional(),
  colour: z.string().max(40).optional(),
  seatingCapacity: z.number().int().min(1).max(60).optional(),
  features: z.array(z.string().max(60)).max(30).optional(),
  serviceHistoryNotes: z.string().max(2000).optional(),
}).passthrough();

const equipmentDetailsSchema = z.object({
  equipmentKind: z.string().max(60).optional(),
  make: z.string().max(80).optional(),
  model: z.string().max(80).optional(),
  capacityNotes: z.string().max(500).optional(),
  condition: z.enum(['excellent', 'good', 'fair', 'needs_work']).optional(),
  requiresOperator: z.string().max(80).optional(),
  deliveryOptions: z.array(z.string().max(80)).max(20).optional(),
  safetyRequirements: z.string().max(2000).optional(),
  year: z.number().int().min(1980).max(2030).optional(),
  technicalSpecs: z.string().max(4000).optional(),
  powerRequirements: z.string().max(500).optional(),
  rentalOrSaleTerms: z.string().max(2000).optional(),
  availabilityNotes: z.string().max(2000).optional(),
  deliveryNotes: z.string().max(2000).optional(),
  modelYear: z.number().int().min(1980).max(2030).optional(),
  serialNumberMasked: z.string().max(80).optional(),
  fuelType: z.string().max(40).optional(),
  transportNotes: z.string().max(2000).optional(),
}).passthrough();

const createAssetSchema = z.object({
  type: z.enum(['accommodation_unit', 'property', 'land_parcel', 'vehicle', 'equipment', 'other']),
  countryCode: z.string().length(2).optional(),
  localityId: z.string().uuid().optional(),
  parentAssetId: z.string().uuid().optional(),
  partyRole: z.enum(['owner', 'manager', 'agent', 'authorized_advertiser']).optional(),
  details: z
    .union([
      accommodationDetailsSchema,
      propertyDetailsSchema,
      landDetailsSchema,
      vehicleDetailsSchema,
      equipmentDetailsSchema,
      z.record(z.unknown()),
    ])
    .optional(),
});

const linkPartySchema = z.object({
  partyId: z.string().uuid(),
  role: z.enum(['owner', 'manager', 'agent', 'authorized_advertiser']),
});

@ApiTags('assets')
@ApiBearerAuth()
@Controller()
export class AssetsController {
  constructor(
    @Inject(AssetsService) private readonly assets: AssetsService,
    @Optional() @Inject(RateLimiter) private readonly limiter?: RateLimiter,
  ) {}

  @Post('organizations/:partyId/assets')
  create(
    @CurrentPrincipal() principal: Principal,
    @Param('partyId') partyId: string,
    @Body() body: unknown,
  ) {
    if (this.limiter && !this.limiter.allow(`asset:create:${principal.userId}`, 20, 60_000)) {
      throw errors.tooManyRequests(60);
    }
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
