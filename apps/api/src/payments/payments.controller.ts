import { Body, Controller, Get, Headers, Param, Post, Req, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/public.decorator.js';
import type { Request } from 'express';
import { z } from 'zod';
import { idempotencyKey } from '../common/http.js';
import { errors } from '../common/errors.js';
import { parseBody } from '../common/validation.js';
import { AuthorizationService } from '../auth/authorization.service.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { PaymentsService } from './payments.service.js';

const createIntentSchema = z.object({ bookingId: z.string().uuid() });
const refundSchema = z.object({
  paymentIntentId: z.string().uuid(),
  amountMinor: z.string().regex(/^\d+$/),
  reason: z.string().min(1).max(500),
});
const refundTransitionSchema = z.object({
  toStatus: z.enum(['requested', 'processing', 'succeeded', 'failed', 'cancelled']),
});

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(
    @Inject(PaymentsService) private readonly payments: PaymentsService,
    @Inject(AuthorizationService) private readonly authorization: AuthorizationService,
  ) {}

  @Post('payment-intents')
  @ApiBearerAuth()
  async createIntent(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const input = parseBody(createIntentSchema, body);
    const key = idempotencyKey(req);
    if (!key) throw errors.validation('Idempotency-Key header is required for payment intents');
    return this.payments.createPaymentIntent(principal, { bookingId: input.bookingId, idempotencyKey: key });
  }

  @Get('payment-intents/:id')
  @ApiBearerAuth()
  getIntent(@Param('id') id: string) {
    return this.payments.getPaymentIntent(id);
  }

  @Post('refunds')
  @ApiBearerAuth()
  async refund(
    @CurrentPrincipal() principal: Principal,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    // Finance-gated (PAY-007/OPS-005): dedicated refund permission.
    this.authorization.requireStaffPermission(principal, 'payment.refund', {
      resourceKind: 'refund',
    });
    const input = parseBody(refundSchema, body);
    const key = idempotencyKey(req);
    if (!key) throw errors.validation('Idempotency-Key header is required for refunds');
    return this.payments.requestRefund(principal, { ...input, idempotencyKey: key });
  }

  @Post('refunds/:id/status')
  @ApiBearerAuth()
  refundStatus(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    this.authorization.requireStaffPermission(principal, 'payment.reconcile', {
      resourceKind: 'refund',
      resourceId: id,
    });
    const input = parseBody(refundTransitionSchema, body);
    return this.payments.transitionRefund(principal, id, input.toStatus);
  }

  /**
   * Provider webhook ingress — isolated from user auth, signature-verified,
   * stored before processing (PAY-003). Sandbox scheme: HMAC-SHA256 over the
   * raw body with PAYMENT_SANDBOX_SECRET (ADR-003 replaces per provider).
   */
  @Post('webhooks/sandbox')
  @Public()
  async webhook(
    @Req() req: Request & { rawBody?: string },
    @Headers('x-sandbox-signature') signature: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    const raw = req.rawBody ?? JSON.stringify(body ?? {});
    const valid = this.payments.verifySignature(raw, signature);
    if (!valid) throw errors.forbidden('Invalid webhook signature');
    const providerAccountId = await this.payments.ensureSandboxProviderAccount();
    const providerEventId = typeof body['id'] === 'string' ? (body['id'] as string) : undefined;
    const eventType = typeof body['type'] === 'string' ? (body['type'] as string) : undefined;
    if (!providerEventId || !eventType) {
      throw errors.validation('Webhook payload needs id and type');
    }
    return this.payments.handleWebhook({
      providerAccountId,
      providerEventId,
      eventType,
      payload: body,
      signatureValid: valid,
    });
  }
}
