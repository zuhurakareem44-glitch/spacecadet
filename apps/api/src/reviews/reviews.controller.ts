import { Body, Controller, Get, Param, Post, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { parseBody } from '../common/validation.js';
import { Public } from '../common/public.decorator.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { ReviewsService } from './reviews.service.js';

const createReviewSchema = z.object({
  listingId: z.string().uuid(),
  bookingId: z.string().uuid().optional(),
  dealId: z.string().uuid().optional(),
  overallRating: z.number().int().min(1).max(5),
  ratingDimensions: z.record(z.number()).optional(),
  body: z.string().max(5000).optional(),
});

@ApiTags('reviews')
@Controller()
export class ReviewsController {
  constructor(@Inject(ReviewsService) private readonly reviews: ReviewsService) {}

  @Post('transactions/:id/reviews')
  @ApiBearerAuth()
  createForTransaction(
    @CurrentPrincipal() principal: Principal,
    @Param('id') transactionId: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(createReviewSchema, body);
    // Route id is the booking/deal id; body may also carry it explicitly.
    return this.reviews.createReview(principal, {
      ...input,
      bookingId: input.bookingId ?? transactionId,
    });
  }

  @Post('reviews')
  @ApiBearerAuth()
  create(@CurrentPrincipal() principal: Principal, @Body() body: unknown) {
    return this.reviews.createReview(principal, parseBody(createReviewSchema, body));
  }

  @Get('listings/:id/reviews')
  @Public()
  list(@Param('id') id: string) {
    return this.reviews.listForListing(id);
  }

  @Post('reviews/:id/report')
  @ApiBearerAuth()
  report(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.reviews.flagReview(principal, id);
  }
}
