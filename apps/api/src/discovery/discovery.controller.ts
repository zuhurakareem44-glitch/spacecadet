import { Controller, Get, Param, Query, Inject, Optional, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../common/public.decorator.js';
import { DiscoveryService } from './discovery.service.js';
import { RateLimiter } from '../common/rate-limit.js';
import { errors } from '../common/errors.js';

@ApiTags('discovery')
@Controller()
export class DiscoveryController {
  constructor(
    @Inject(DiscoveryService) private readonly discovery: DiscoveryService,
    @Optional() @Inject(RateLimiter) private readonly limiter?: RateLimiter,
  ) {}

  private guard(key: string, limit: number, windowMs = 60_000): void {
    if (!this.limiter) return;
    if (!this.limiter.allow(key, limit, windowMs)) throw errors.tooManyRequests(Math.ceil(windowMs / 1000));
  }

  @Get('listings')
  @Public()
  @ApiOperation({ summary: 'Public marketplace search (MKT-001/002) — category-aware filters, sorting, unit-aware prices' })
  search(@Query() query: Record<string, string>, @Req() req?: Request) {
    this.guard(`search:${req?.ip ?? 'unknown'}`, 120, 60_000);
    const num = (k: string) => (query[k] !== undefined && query[k] !== '' ? Number(query[k]) : undefined);
    return this.discovery.search({
      q: query['q'],
      category: query['category'],
      transactionMode: query['transactionMode'],
      priceUnit: query['priceUnit'],
      minPriceMinor: query['minPriceMinor'],
      maxPriceMinor: query['maxPriceMinor'],
      localitySlug: query['localitySlug'],
      countryCode: query['countryCode'],
      sort: (query['sort'] as never) || undefined,
      bedrooms: num('bedrooms'),
      bathrooms: num('bathrooms'),
      furnished: query['furnished'] || undefined,
      guests: num('guests'),
      minAreaSqm: num('minAreaSqm'),
      maxAreaSqm: num('maxAreaSqm'),
      vehicleMake: query['vehicleMake'] || undefined,
      vehicleYearMin: num('vehicleYearMin'),
      transmission: query['transmission'] || undefined,
      condition: query['condition'] || undefined,
      limit: num('limit'),
      offset: num('offset'),
    });
  }

  @Get('search/suggestions')
  @Public()
  @ApiOperation({ summary: 'Autocomplete suggestions (titles + localities)' })
  suggestions(@Query('q') q: string, @Req() req?: Request) {
    this.guard(`suggest:${req?.ip ?? 'unknown'}`, 60, 60_000);
    return this.discovery.suggestions(q ?? '');
  }

  @Get('map/listings')
  @Public()
  @ApiOperation({ summary: 'Map markers for the same eligible result set (MKT-003)' })
  map(@Query() query: Record<string, string>, @Req() req?: Request) {
    this.guard(`map:${req?.ip ?? 'unknown'}`, 30, 60_000);
    // Same eligible set as list search: forward every filter the web page
    // sends (keyword, transaction mode, price unit/range, detail filters).
    const num = (k: string) => (query[k] !== undefined && query[k] !== '' ? Number(query[k]) : undefined);
    return this.discovery.mapListings({
      q: query['q'],
      category: query['category'],
      transactionMode: query['transactionMode'],
      priceUnit: query['priceUnit'],
      minPriceMinor: query['minPriceMinor'],
      maxPriceMinor: query['maxPriceMinor'],
      localitySlug: query['localitySlug'],
      countryCode: query['countryCode'],
      sort: (query['sort'] as never) || undefined,
      bedrooms: num('bedrooms'),
      bathrooms: num('bathrooms'),
      furnished: query['furnished'] || undefined,
      guests: num('guests'),
      minAreaSqm: num('minAreaSqm'),
      maxAreaSqm: num('maxAreaSqm'),
      vehicleMake: query['vehicleMake'] || undefined,
      vehicleYearMin: num('vehicleYearMin'),
      transmission: query['transmission'] || undefined,
      condition: query['condition'] || undefined,
    });
  }
}
