import { Controller, Get, Param, Query, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/public.decorator.js';
import { DiscoveryService } from './discovery.service.js';

@ApiTags('discovery')
@Controller()
export class DiscoveryController {
  constructor(@Inject(DiscoveryService) private readonly discovery: DiscoveryService) {}

  @Get('listings')
  @Public()
  @ApiOperation({ summary: 'Public marketplace search (MKT-001/002) — category-aware filters, sorting, unit-aware prices' })
  search(@Query() query: Record<string, string>) {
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
  suggestions(@Query('q') q: string) {
    return this.discovery.suggestions(q ?? '');
  }

  @Get('map/listings')
  @Public()
  @ApiOperation({ summary: 'Map markers for the same eligible result set (MKT-003)' })
  map(@Query() query: Record<string, string>) {
    return this.discovery.mapListings({
      category: query['category'],
      countryCode: query['countryCode'],
    });
  }
}
