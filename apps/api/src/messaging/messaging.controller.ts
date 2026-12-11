import { Body, Controller, Delete, Get, Param, Post, Query, Inject, HttpCode } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { parseBody } from '../common/validation.js';
import { CurrentPrincipal } from '../auth/principal.decorator.js';
import type { Principal } from '../auth/auth.types.js';
import { errors } from '../common/errors.js';
import { MessagingService } from './messaging.service.js';

const sendMessageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Message body is required')
    .max(5000, 'Message body is too long'),
  clientMessageId: z.string().max(100).optional(),
});
const readSchema = z.object({ upToMessageId: z.string().uuid().optional() });
const reportSchema = z.object({ reason: z.string().trim().min(1).max(500) });
const muteSchema = z.object({ muted: z.boolean() });
const emptySchema = z.object({}).passthrough();

@ApiTags('messaging')
@ApiBearerAuth()
@Controller()
export class MessagingController {
  constructor(@Inject(MessagingService) private readonly messaging: MessagingService) {}

  @Get('conversations/unread-count')
  unreadCount(@CurrentPrincipal() principal: Principal) {
    return this.messaging.unreadCount(principal);
  }

  @Get('conversations')
  inbox(@CurrentPrincipal() principal: Principal) {
    return this.messaging.listInbox(principal);
  }

  @Get('search/conversations')
  search(@CurrentPrincipal() principal: Principal, @Query('q') q: string) {
    return this.messaging.searchConversations(principal, q ?? '');
  }

  @Get('conversations/:id')
  thread(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.messaging.getThread(principal, id);
  }

  @Get('conversations/:id/messages')
  messagesSince(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Query('since') since?: string,
  ) {
    if (since !== undefined && since !== '') {
      const parsed = new Date(since);
      if (Number.isNaN(parsed.getTime())) {
        throw errors.validation('since must be a valid ISO date-time');
      }
      return this.messaging.listSince(principal, id, parsed);
    }
    return this.messaging.listSince(principal, id, new Date(0));
  }

  @Post('conversations/:id/messages')
  send(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(sendMessageSchema, body);
    return this.messaging.sendMessage(principal, id, input.body, input.clientMessageId);
  }

  @Post('conversations/:id/read')
  markRead(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(readSchema, body ?? {});
    return this.messaging.markRead(principal, id, input.upToMessageId);
  }

  @Post('conversations/:id/typing')
  typing(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    parseBody(emptySchema, body ?? {});
    return this.messaging.setTyping(principal, id);
  }

  @Post('messages/:id/report')
  report(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(reportSchema, body);
    return this.messaging.reportMessage(principal, id, input.reason);
  }

  @Delete('messages/:id')
  @HttpCode(200)
  remove(@CurrentPrincipal() principal: Principal, @Param('id') id: string) {
    return this.messaging.deleteMessage(principal, id);
  }

  @Post('conversations/:id/block')
  block(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    parseBody(emptySchema, body ?? {});
    return this.messaging.blockConversation(principal, id);
  }

  @Post('conversations/:id/unblock')
  unblock(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    parseBody(emptySchema, body ?? {});
    return this.messaging.unblockConversation(principal, id);
  }

  @Post('conversations/:id/mute')
  mute(
    @CurrentPrincipal() principal: Principal,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const input = parseBody(muteSchema, body);
    return this.messaging.setMute(principal, id, input.muted);
  }
}
