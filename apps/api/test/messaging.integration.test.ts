/**
 * Messaging integration tests: enquiry-seeded threads, inbox/unread counts,
 * read receipts, participant authorization, reports, soft-delete, blocks,
 * mutes, idempotent sends, since-polling, and conversation search.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { AuthGuard } from '../src/auth/auth.guard.js';
import { AuthService } from '../src/auth/auth.service.js';
import { Reflector } from '@nestjs/core';
import { ApiExceptionFilter } from '../src/common/exception.filter.js';

let app: INestApplication;
let server: ReturnType<INestApplication['getHttpServer']>;
let customerToken = '';
let sellerToken = '';
let strangerToken = '';
let offerId = '';
let conversationId = '';
let openingMessageId = '';
let sellerMessageId = '';

interface SerializedMessage {
  id: string;
  body: string;
  deleted: boolean;
  mine: boolean;
  clientMessageId: string | null;
}

async function login(email: string): Promise<string> {
  const res = await request(server)
    .post('/api/v1/auth/login')
    .send({ email, password: 'demo-password-123' })
    .expect(201);
  return (res.body as { accessToken: string }).accessToken;
}

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalGuards(new AuthGuard(app.get(AuthService), app.get(Reflector)));
  app.useGlobalFilters(new ApiExceptionFilter());
  await app.init();
  server = app.getHttpServer();

  await request(server).post('/api/v1/demo/seed').expect(201);
  customerToken = await login('zuhura@spacecadet.example');
  sellerToken = await login('seller@spacecadet.example');
  // A true stranger: fresh customer with no relationship to the thread.
  // (The demo admin holds platform_administrator, a support-observer role
  // that is intentionally allowed to read — assertParticipant grants it.)
  const strangerEmail = `stranger-${Date.now()}@example.com`;
  const registered = await request(server)
    .post('/api/v1/auth/register')
    .send({ email: strangerEmail, password: 'demo-password-123', displayName: 'Stranger Case' })
    .expect(201);
  strangerToken = (registered.body as { accessToken: string }).accessToken;

  const res = await request(server).get('/api/v1/listings?q=apartment').expect(200);
  const item = (res.body as { items: Array<{ offers: Array<{ id: string }> }> }).items[0]!;
  offerId = item.offers[0]!.id;
}, 120_000);

afterAll(async () => {
  await app.close();
});

describe('messaging flow', () => {
  it('(1) enquiry with a message seeds the opening message in the thread', async () => {
    const created = await request(server)
      .post(`/api/v1/offers/${offerId}/enquiries`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ message: 'Hello, is this apartment still available for June?' })
      .expect(201);
    conversationId = (created.body as { conversationId: string }).conversationId;
    expect(conversationId).toBeTruthy();

    const thread = await request(server)
      .get(`/api/v1/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const messages = (thread.body as { messages: SerializedMessage[] }).messages;
    expect(messages).toHaveLength(1);
    expect(messages[0]!.body).toContain('still available for June');
    expect(messages[0]!.mine).toBe(true);
    openingMessageId = messages[0]!.id;
  });

  it('(2) seller reply appears in customer inbox lastMessage with unreadCount 1', async () => {
    const sent = await request(server)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ body: 'Yes, it is available — happy to arrange a viewing.' })
      .expect(201);
    sellerMessageId = (sent.body as { id: string }).id;
    expect(sellerMessageId).toBeTruthy();

    const inbox = await request(server)
      .get('/api/v1/conversations')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const row = (inbox.body as Array<{
      id: string;
      lastMessage: { body: string } | null;
      unreadCount: number;
    }>).find((c) => c.id === conversationId);
    expect(row).toBeTruthy();
    expect(row!.lastMessage?.body).toContain('happy to arrange a viewing');
    expect(row!.unreadCount).toBe(1);
  });

  it('(3) marking read clears the unread count', async () => {
    const read = await request(server)
      .post(`/api/v1/conversations/${conversationId}/read`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({})
      .expect(201);
    expect((read.body as { unreadCount: number }).unreadCount).toBe(0);

    const count = await request(server)
      .get('/api/v1/conversations/unread-count')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect((count.body as { count: number }).count).toBe(0);
  });

  it('(4) a non-participant cannot read the thread', async () => {
    await request(server)
      .get(`/api/v1/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${strangerToken}`)
      .expect(403);
  });

  it('(5) reporting a message opens a report; duplicate report conflicts', async () => {
    const reported = await request(server)
      .post(`/api/v1/messages/${sellerMessageId}/report`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Impossible to reach by phone' })
      .expect(201);
    expect((reported.body as { status: string }).status).toBe('open');

    const duplicate = await request(server)
      .post(`/api/v1/messages/${sellerMessageId}/report`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ reason: 'Still impossible' });
    expect(duplicate.status).toBe(409);
    expect(JSON.stringify(duplicate.body)).toContain('ALREADY_REPORTED');
  });

  it('(9) idempotent clientMessageId resend returns the same message id', async () => {
    const first = await request(server)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ body: 'Parking is included in the rent.', clientMessageId: 'msg-suite-1' })
      .expect(201);
    const second = await request(server)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ body: 'Parking is included in the rent.', clientMessageId: 'msg-suite-1' })
      .expect(201);
    expect((second.body as { id: string }).id).toBe((first.body as { id: string }).id);

    const thread = await request(server)
      .get(`/api/v1/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const matches = (thread.body as { messages: SerializedMessage[] }).messages.filter(
      (m) => m.clientMessageId === 'msg-suite-1',
    );
    expect(matches).toHaveLength(1);
  });

  it('(10) since-polling returns only newer messages', async () => {
    const thread = await request(server)
      .get(`/api/v1/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const messages = (thread.body as { messages: SerializedMessage[] }).messages;
    const marker = messages[messages.length - 1]!;
    const since = encodeURIComponent('2999-01-01T00:00:00.000Z');
    const future = await request(server)
      .get(`/api/v1/conversations/${conversationId}/messages?since=${since}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect(future.body).toHaveLength(0);

    const epoch = encodeURIComponent('2000-01-01T00:00:00.000Z');
    const all = await request(server)
      .get(`/api/v1/conversations/${conversationId}/messages?since=${epoch}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect((all.body as SerializedMessage[]).length).toBe(messages.length);
    expect((all.body as SerializedMessage[]).some((m) => m.id === marker.id)).toBe(true);

    const invalid = await request(server)
      .get(`/api/v1/conversations/${conversationId}/messages?since=not-a-date`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(invalid.status).toBe(400);
  });

  it('(11) search finds messages in my conversations only', async () => {
    const found = await request(server)
      .get('/api/v1/search/conversations?q=Parking')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const rows = found.body as Array<{ conversationId: string; message: { body: string } }>;
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows.some((r) => r.conversationId === conversationId)).toBe(true);

    const stranger = await request(server)
      .get('/api/v1/search/conversations?q=Parking')
      .set('Authorization', `Bearer ${strangerToken}`)
      .expect(200);
    expect(stranger.body).toHaveLength(0);
  });

  it('(6) sender can delete own message; deleting another user\u2019s message is forbidden', async () => {
    const sent = await request(server)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ body: 'Temporary message to delete.' })
      .expect(201);
    const tempId = (sent.body as { id: string }).id;

    await request(server)
      .delete(`/api/v1/messages/${tempId}`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .expect(403);

    await request(server)
      .delete(`/api/v1/messages/${tempId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    const thread = await request(server)
      .get(`/api/v1/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const deleted = (thread.body as { messages: SerializedMessage[] }).messages.find(
      (m) => m.id === tempId,
    );
    expect(deleted?.deleted).toBe(true);
    expect(deleted?.body).toBe('');
    void openingMessageId;
  });

  it('(7) blocking prevents sending; unblocking restores it', async () => {
    await request(server)
      .post(`/api/v1/conversations/${conversationId}/block`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({})
      .expect(201);

    const blockedSend = await request(server)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ body: 'Are you there?' });
    expect(blockedSend.status).toBe(409);
    expect(JSON.stringify(blockedSend.body)).toContain('CONVERSATION_BLOCKED');

    await request(server)
      .post(`/api/v1/conversations/${conversationId}/unblock`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({})
      .expect(201);

    await request(server)
      .post(`/api/v1/conversations/${conversationId}/messages`)
      .set('Authorization', `Bearer ${sellerToken}`)
      .send({ body: 'Thanks for unblocking — viewing still works.' })
      .expect(201);
  });

  it('(8) muting excludes the conversation from the global unread count', async () => {
    await request(server)
      .post(`/api/v1/conversations/${conversationId}/mute`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ muted: true })
      .expect(201);

    const inbox = await request(server)
      .get('/api/v1/conversations')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    const row = (inbox.body as Array<{ id: string; muted: boolean }>).find(
      (c) => c.id === conversationId,
    );
    expect(row?.muted).toBe(true);

    const count = await request(server)
      .get('/api/v1/conversations/unread-count')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);
    expect((count.body as { count: number }).count).toBe(0);

    await request(server)
      .post(`/api/v1/conversations/${conversationId}/mute`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ muted: false })
      .expect(201);
  });
});
