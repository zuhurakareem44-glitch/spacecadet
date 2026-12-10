import { Body, Controller, Get, Param, Post, Req, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { z } from 'zod';
import { idempotencyKey } from '../common/http.js';
import { parseBody } from '../common/validation.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { BookingsService } from './bookings.service.js';

const holdSchema = z.object({
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  timeZone: z.string().optional(),
});

@ApiTags('bookings')
@ApiBearerAuth()
@Controller()
export class BookingsController {
  constructor(@Inject(BookingsService) private readonly bookings: BookingsService) {}

  @Post('offers/:offerId/booking-holds')
  @ApiOperation({ summary: 'Create a concurrency-safe booking hold (BKG-004)' })
  hold(
    @CurrentPrincipal() principal: Principal,
    @Param('offerId') offerId: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const input = parseBody(holdSchema, body);
    return this.bookings.placeHold(principal, offerId, {
      ...input,
      idempotencyKey: idempotencyKey(req),
    });
  }

  @Get('bookings/:id')
  get(@Param('id') id: string) {
    return this.bookings.getBooking(id);
  }

  @Get('me/bookings')
  mine(@CurrentPrincipal() principal: Principal) {
    return this.bookings.listForCustomer(principal);
  }

  @Get('seller/bookings')
  seller(@CurrentPrincipal() principal: Principal) {
    return this.bookings.listForSeller(principal);
  }

  @Post('bookings/:id/confirm')
  confirm(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.bookings.confirm(principal, id);
  }

  @Post('bookings/:id/cancel')
  cancel(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(z.object({ by: z.enum(['customer', 'seller']).default('customer') }), body ?? {});
    return this.bookings.cancel(principal, id, input.by ?? 'customer');
  }

  @Post('bookings/:id/check-in')
  checkIn(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.bookings.checkIn(principal, id);
  }

  @Post('bookings/:id/complete')
  complete(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.bookings.complete(principal, id);
  }

  @Post('bookings/:id/no-show')
  noShow(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.bookings.noShow(principal, id);
  }
}
