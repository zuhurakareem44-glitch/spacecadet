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
  @ApiOperation({ summary: 'Public marketplace search (MKT-001/002)' })
  search(@Query() query: Record<string, string>) {
    return this.discovery.search({
      q: query['q'],
      category: query['category'],
      transactionMode: query['transactionMode'],
      priceUnit: query['priceUnit'],
      minPriceMinor: query['minPriceMinor'],
      maxPriceMinor: query['maxPriceMinor'],
      localitySlug: query['localitySlug'],
      countryCode: query['countryCode'],
      limit: query['limit'] ? Number(query['limit']) : undefined,
      offset: query['offset'] ? Number(query['offset']) : undefined,
    });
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
