/**
 * Messaging: conversations, read receipts, reports, mutes, blocks, typing.
 * Authorization reuses the CRM participant model (direct participant row,
 * active member of a participant party, or support staff). All list queries
 * are filtered in SQL by participant/party — never full-table scans.
 */
import { Inject } from '@nestjs/common';
import { DB_HANDLE } from '../database/database.module.js';
import { and, desc, eq, gt, ilike, inArray, isNull, lte, ne, or } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { SpaceCadetDb } from '@spacecadet/database';
import {
  conversationBlocks,
  conversationMutes,
  conversationParticipants,
  conversationTyping,
  conversations,
  enquiries,
  listingContentVersions,
  listingOffers,
  listings,
  messageReads,
  messageReports,
  messages,
  parties,
  userProfiles,
} from '@spacecadet/database';
import { errors } from '../common/errors.js';
import { AuditService } from '../audit/audit.service.js';
import { RateLimiter } from '../common/rate-limit.js';
import type { Principal } from '../auth/auth.types.js';

type MessageRow = typeof messages.$inferSelect;

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export class MessagingService {
  constructor(
    @Inject(DB_HANDLE) private readonly db: SpaceCadetDb,
    private readonly audit: AuditService,
    private readonly limiter: RateLimiter,
  ) {}

  private activePartyIds(principal: Principal): string[] {
    return principal.memberships.filter((m) => m.status === 'active').map((m) => m.partyId);
  }

  private isSupport(principal: Principal): boolean {
    return (
      principal.staffRoles.includes('support_agent') ||
      principal.staffRoles.includes('platform_administrator')
    );
  }

  private async assertParticipant(principal: Principal, conversationId: string): Promise<void> {
    const rows = await this.db
      .select()
      .from(conversationParticipants)
      .where(eq(conversationParticipants.conversationId, conversationId));
    const mine = rows.some((p) => p.userId === principal.userId);
    const partyIds = new Set(rows.flatMap((p) => (p.partyId ? [p.partyId] : [])));
    const viaParty = principal.memberships.some(
      (m) => m.status === 'active' && partyIds.has(m.partyId),
    );
    if (!mine && !viaParty && !this.isSupport(principal)) {
      throw errors.forbidden('You are not a participant in this conversation');
    }
  }

  private async conversationIdsFor(principal: Principal): Promise<string[]> {
    const partyIds = this.activePartyIds(principal);
    const conds = [eq(conversationParticipants.userId, principal.userId)];
    if (partyIds.length > 0) conds.push(inArray(conversationParticipants.partyId, partyIds));
    const rows = await this.db
      .select({ conversationId: conversationParticipants.conversationId })
      .from(conversationParticipants)
      .where(or(...conds));
    return [...new Set(rows.map((r) => r.conversationId))];
  }

  private serializeMessage(row: MessageRow, principal: Principal, displayName?: string) {
    const deleted = row.deletedAt != null;
    return {
      id: row.id,
      conversationId: row.conversationId,
      senderUserId: row.senderUserId,
      senderDisplayName: displayName ?? (row.senderUserId === principal.userId ? principal.displayName : ''),
      body: deleted ? '' : row.body,
      deleted,
      clientMessageId: row.clientMessageId,
      readAt: row.readAt,
      mine: row.senderUserId === principal.userId,
      createdAt: row.createdAt,
    };
  }

  private async serializeMessages(
    rows: MessageRow[],
    principal: Principal,
  ): Promise<ReturnType<MessagingService['serializeMessage']>[]> {
    const senderIds = [...new Set(rows.flatMap((r) => (r.senderUserId ? [r.senderUserId] : [])))];
    const names = new Map<string, string>();
    if (senderIds.length > 0) {
      const profiles = await this.db
        .select({ userId: userProfiles.userId, displayName: userProfiles.displayName })
        .from(userProfiles)
        .where(inArray(userProfiles.userId, senderIds));
      for (const p of profiles) names.set(p.userId, p.displayName);
    }
    return rows.map((r) =>
      this.serializeMessage(r, principal, r.senderUserId ? names.get(r.senderUserId) : ''),
    );
  }

  private async latestTitle(listingId: string | null | undefined): Promise<string | null> {
    if (!listingId) return null;
    const rows = await this.db
      .select({ title: listingContentVersions.title })
      .from(listingContentVersions)
      .where(eq(listingContentVersions.listingId, listingId))
      .orderBy(desc(listingContentVersions.version))
      .limit(1);
    return rows[0]?.title ?? null;
  }

  private async otherTyping(conversationId: string, userId: string): Promise<boolean> {
    const rows = await this.db
      .select({ typingUntil: conversationTyping.typingUntil })
      .from(conversationTyping)
      .where(
        and(
          eq(conversationTyping.conversationId, conversationId),
          ne(conversationTyping.userId, userId),
          gt(conversationTyping.typingUntil, new Date()),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  async listInbox(principal: Principal) {
    const conversationIds = await this.conversationIdsFor(principal);
    if (conversationIds.length === 0) return [];
    const partyIds = this.activePartyIds(principal);
    const participantConds = [eq(conversationParticipants.userId, principal.userId)];
    if (partyIds.length > 0) participantConds.push(inArray(conversationParticipants.partyId, partyIds));

    const convRows = await this.db
      .select()
      .from(conversations)
      .where(inArray(conversations.id, conversationIds))
      .orderBy(desc(conversations.updatedAt));
    if (convRows.length === 0) return [];

    const enquiryIds = convRows.flatMap((c) => (c.enquiryId ? [c.enquiryId] : []));
    const enquiryRows = enquiryIds.length
      ? await this.db.select().from(enquiries).where(inArray(enquiries.id, enquiryIds))
      : [];
    const enquiryById = new Map(enquiryRows.map((e) => [e.id, e]));

    const offerIds = enquiryRows.map((e) => e.offerId);
    const offerRows = offerIds.length
      ? await this.db.select().from(listingOffers).where(inArray(listingOffers.id, offerIds))
      : [];
    const offerById = new Map(offerRows.map((o) => [o.id, o]));

    const listingIds = offerRows.map((o) => o.listingId);
    const listingRows = listingIds.length
      ? await this.db.select().from(listings).where(inArray(listings.id, listingIds))
      : [];
    const listingById = new Map(listingRows.map((l) => [l.id, l]));

    const titleRows = listingIds.length
      ? await this.db
          .select({
            listingId: listingContentVersions.listingId,
            title: listingContentVersions.title,
            version: listingContentVersions.version,
          })
          .from(listingContentVersions)
          .where(inArray(listingContentVersions.listingId, listingIds))
          .orderBy(desc(listingContentVersions.version))
      : [];
    const titleByListing = new Map<string, string>();
    for (const row of titleRows) {
      if (!titleByListing.has(row.listingId)) titleByListing.set(row.listingId, row.title);
    }

    const participantRows = await this.db
      .select()
      .from(conversationParticipants)
      .where(inArray(conversationParticipants.conversationId, conversationIds));
    const byConversation = new Map<string, typeof participantRows>();
    for (const p of participantRows) {
      const list = byConversation.get(p.conversationId) ?? [];
      list.push(p);
      byConversation.set(p.conversationId, list);
    }

    const lastRows = await this.db
      .select()
      .from(messages)
      .where(inArray(messages.conversationId, conversationIds))
      .orderBy(desc(messages.createdAt));
    const lastByConv = new Map<string, MessageRow>();
    for (const m of lastRows) {
      if (!lastByConv.has(m.conversationId)) lastByConv.set(m.conversationId, m);
    }

    const unreadRows = await this.db
      .select({ conversationId: messages.conversationId })
      .from(messages)
      .where(
        and(
          inArray(messages.conversationId, conversationIds),
          ne(messages.senderUserId, principal.userId),
          isNull(messages.readAt),
          isNull(messages.deletedAt),
        ),
      );
    const unreadByConv = new Map<string, number>();
    for (const r of unreadRows) {
      unreadByConv.set(r.conversationId, (unreadByConv.get(r.conversationId) ?? 0) + 1);
    }

    const muteRows = await this.db
      .select()
      .from(conversationMutes)
      .where(
        and(
          inArray(conversationMutes.conversationId, conversationIds),
          eq(conversationMutes.userId, principal.userId),
        ),
      );
    const mutedIds = new Set(muteRows.map((m) => m.conversationId));

    const typingRows = await this.db
      .select()
      .from(conversationTyping)
      .where(
        and(
          inArray(conversationTyping.conversationId, conversationIds),
          ne(conversationTyping.userId, principal.userId),
          gt(conversationTyping.typingUntil, new Date()),
        ),
      );
    const typingIds = new Set(typingRows.map((t) => t.conversationId));

    const partyDisplayIds = new Set<string>();
    const counterpartUserIds = new Set<string>();
    for (const conv of convRows) {
      const enquiry = conv.enquiryId ? enquiryById.get(conv.enquiryId) : undefined;
      if (enquiry && principal.userId === enquiry.customerUserId) {
        partyDisplayIds.add(enquiry.assignedPartyId);
      } else if (enquiry?.customerUserId) {
        counterpartUserIds.add(enquiry.customerUserId);
      }
    }
    const partyRows = partyDisplayIds.size
      ? await this.db.select().from(parties).where(inArray(parties.id, [...partyDisplayIds]))
      : [];
    const partyNameById = new Map(partyRows.map((p) => [p.id, p.displayName]));
    const profileRows = counterpartUserIds.size
      ? await this.db
          .select({ userId: userProfiles.userId, displayName: userProfiles.displayName })
          .from(userProfiles)
          .where(inArray(userProfiles.userId, [...counterpartUserIds]))
      : [];
    const profileNameById = new Map(profileRows.map((p) => [p.userId, p.displayName]));

    return convRows.map((conv) => {
      const enquiry = conv.enquiryId ? enquiryById.get(conv.enquiryId) : undefined;
      const offer = enquiry ? offerById.get(enquiry.offerId) : undefined;
      const listing = offer ? listingById.get(offer.listingId) : undefined;
      let counterparty: { userId: string | null; displayName: string; partyId: string | null };
      if (enquiry && principal.userId === enquiry.customerUserId) {
        counterparty = {
          userId: null,
          displayName: partyNameById.get(enquiry.assignedPartyId) ?? '',
          partyId: enquiry.assignedPartyId,
        };
      } else if (enquiry?.customerUserId) {
        counterparty = {
          userId: enquiry.customerUserId,
          displayName: profileNameById.get(enquiry.customerUserId) ?? '',
          partyId: null,
        };
      } else {
        const other = (byConversation.get(conv.id) ?? []).find(
          (p) => p.userId && p.userId !== principal.userId,
        );
        counterparty = {
          userId: other?.userId ?? null,
          displayName: '',
          partyId: other?.partyId ?? null,
        };
      }
      const last = lastByConv.get(conv.id);
      return {
        id: conv.id,
        enquiryId: conv.enquiryId,
        offerId: enquiry?.offerId ?? null,
        listingId: offer?.listingId ?? listing?.id ?? null,
        listingTitle: listing ? (titleByListing.get(listing.id) ?? null) : null,
        listingSlug: listing?.slug ?? null,
        categorySlug: listing?.categorySlug ?? null,
        counterparty,
        lastMessage: last
          ? {
              id: last.id,
              body: last.deletedAt ? '' : last.body,
              senderUserId: last.senderUserId,
              createdAt: last.createdAt,
              deleted: last.deletedAt != null,
            }
          : null,
        unreadCount: unreadByConv.get(conv.id) ?? 0,
        muted: mutedIds.has(conv.id),
        otherTyping: typingIds.has(conv.id),
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
      };
    });
  }

  async unreadCount(principal: Principal): Promise<{ count: number }> {
    const conversationIds = await this.conversationIdsFor(principal);
    if (conversationIds.length === 0) return { count: 0 };
    const muteRows = await this.db
      .select({ conversationId: conversationMutes.conversationId })
      .from(conversationMutes)
      .where(
        and(
          inArray(conversationMutes.conversationId, conversationIds),
          eq(conversationMutes.userId, principal.userId),
        ),
      );
    const mutedIds = new Set(muteRows.map((m) => m.conversationId));
    const blockedRows = await this.db
      .select({ conversationId: conversationBlocks.conversationId })
      .from(conversationBlocks)
      .where(
        and(
          inArray(conversationBlocks.conversationId, conversationIds),
          or(
            eq(conversationBlocks.blockerUserId, principal.userId),
            eq(conversationBlocks.blockedUserId, principal.userId),
          ),
        ),
      );
    const excluded = new Set(blockedRows.map((b) => b.conversationId));
    for (const id of mutedIds) excluded.add(id);
    const eligible = conversationIds.filter((id) => !excluded.has(id));
    if (eligible.length === 0) return { count: 0 };
    const rows = await this.db
      .select({ conversationId: messages.conversationId })
      .from(messages)
      .where(
        and(
          inArray(messages.conversationId, eligible),
          ne(messages.senderUserId, principal.userId),
          isNull(messages.readAt),
          isNull(messages.deletedAt),
        ),
      );
    return { count: rows.length };
  }

  async searchConversations(principal: Principal, q: string) {
    const term = q.trim();
    if (term.length < 2) return [];
    const conversationIds = await this.conversationIdsFor(principal);
    if (conversationIds.length === 0) return [];
    const rows = await this.db
      .select()
      .from(messages)
      .where(
        and(
          inArray(messages.conversationId, conversationIds),
          ilike(messages.body, `%${escapeLike(term)}%`),
          isNull(messages.deletedAt),
        ),
      )
      .orderBy(desc(messages.createdAt))
      .limit(20);
    if (rows.length === 0) return [];

    const convIds = [...new Set(rows.map((r) => r.conversationId))];
    const convRows = await this.db.select().from(conversations).where(inArray(conversations.id, convIds));
    const enquiryIds = convRows.flatMap((c) => (c.enquiryId ? [c.enquiryId] : []));
    const enquiryRows = enquiryIds.length
      ? await this.db.select().from(enquiries).where(inArray(enquiries.id, enquiryIds))
      : [];
    const enquiryById = new Map(enquiryRows.map((e) => [e.id, e]));
    const offerIds = enquiryRows.map((e) => e.offerId);
    const offerRows = offerIds.length
      ? await this.db.select().from(listingOffers).where(inArray(listingOffers.id, offerIds))
      : [];
    const offerById = new Map(offerRows.map((o) => [o.id, o]));
    const listingIds = offerRows.map((o) => o.listingId);
    const titles = new Map<string, string | null>();
    for (const id of new Set(listingIds)) titles.set(id, await this.latestTitle(id));

    return rows.map((row) => {
      const conv = convRows.find((c) => c.id === row.conversationId);
      const enquiry = conv?.enquiryId ? enquiryById.get(conv.enquiryId) : undefined;
      const offer = enquiry ? offerById.get(enquiry.offerId) : undefined;
      return {
        conversationId: row.conversationId,
        listingTitle: offer ? (titles.get(offer.listingId) ?? null) : null,
        message: {
          id: row.id,
          body: row.body,
          senderUserId: row.senderUserId,
          createdAt: row.createdAt,
        },
      };
    });
  }

  async getThread(principal: Principal, conversationId: string) {
    await this.assertParticipant(principal, conversationId);
    const convRows = await this.db.select().from(conversations).where(eq(conversations.id, conversationId));
    const conv = convRows[0];
    if (!conv) throw errors.notFound('Conversation');

    const participantRows = await this.db
      .select()
      .from(conversationParticipants)
      .where(eq(conversationParticipants.conversationId, conversationId));
    const userIds = [...new Set(participantRows.flatMap((p) => (p.userId ? [p.userId] : [])))];
    const partyIds = [...new Set(participantRows.flatMap((p) => (p.partyId ? [p.partyId] : [])))];
    const profiles = userIds.length
      ? await this.db.select().from(userProfiles).where(inArray(userProfiles.userId, userIds))
      : [];
    const nameByUser = new Map(profiles.map((p) => [p.userId, p.displayName]));
    const partyRows = partyIds.length
      ? await this.db.select().from(parties).where(inArray(parties.id, partyIds))
      : [];
    const nameByParty = new Map(partyRows.map((p) => [p.id, p.displayName]));

    const participants = participantRows.map((p) => ({
      userId: p.userId,
      displayName: p.userId
        ? (nameByUser.get(p.userId) ?? '')
        : p.partyId
          ? (nameByParty.get(p.partyId) ?? '')
          : '',
      partyId: p.partyId,
      role: p.role,
    }));

    let listing: { id: string; title: string | null; slug: string | null; categorySlug: string } | null = null;
    if (conv.enquiryId) {
      const enquiryRows = await this.db.select().from(enquiries).where(eq(enquiries.id, conv.enquiryId));
      const enquiry = enquiryRows[0];
      if (enquiry) {
        const offerRows = await this.db.select().from(listingOffers).where(eq(listingOffers.id, enquiry.offerId));
        const offer = offerRows[0];
        if (offer) {
          const listingRows = await this.db.select().from(listings).where(eq(listings.id, offer.listingId));
          const listingRow = listingRows[0];
          if (listingRow) {
            listing = {
              id: listingRow.id,
              title: await this.latestTitle(listingRow.id),
              slug: listingRow.slug,
              categorySlug: listingRow.categorySlug,
            };
          }
        }
      }
    }

    const messageRows = await this.db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(desc(messages.createdAt))
      .limit(200);
    messageRows.reverse();
    const serialized = await this.serializeMessages(messageRows, principal);

    const blockRows = await this.db
      .select()
      .from(conversationBlocks)
      .where(eq(conversationBlocks.conversationId, conversationId));
    const blockedByMe = blockRows.some((b) => b.blockerUserId === principal.userId);
    const iAmBlocked = blockRows.some((b) => b.blockedUserId === principal.userId);

    const muteRows = await this.db
      .select()
      .from(conversationMutes)
      .where(
        and(
          eq(conversationMutes.conversationId, conversationId),
          eq(conversationMutes.userId, principal.userId),
        ),
      )
      .limit(1);

    return {
      id: conv.id,
      enquiryId: conv.enquiryId,
      createdAt: conv.createdAt,
      listing,
      participants,
      messages: serialized,
      otherTyping: await this.otherTyping(conversationId, principal.userId),
      blockedByMe,
      iAmBlocked,
      muted: muteRows.length > 0,
    };
  }

  async listSince(principal: Principal, conversationId: string, since: Date) {
    await this.assertParticipant(principal, conversationId);
    const rows = await this.db
      .select()
      .from(messages)
      .where(and(eq(messages.conversationId, conversationId), gt(messages.createdAt, since)))
      .orderBy(messages.createdAt)
      .limit(200);
    return this.serializeMessages(rows, principal);
  }

  async sendMessage(
    principal: Principal,
    conversationId: string,
    body: string,
    clientMessageId?: string,
  ) {
    await this.assertParticipant(principal, conversationId);

    if (clientMessageId) {
      const existing = await this.db
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, conversationId),
            eq(messages.clientMessageId, clientMessageId),
          ),
        )
        .limit(1);
      if (existing[0]) {
        const [serialized] = await this.serializeMessages([existing[0]], principal);
        return serialized!;
      }
    }

    const participantRows = await this.db
      .select({ userId: conversationParticipants.userId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.conversationId, conversationId));
    const otherUserIds = [...new Set(participantRows.flatMap((p) => (p.userId && p.userId !== principal.userId ? [p.userId] : [])))];
    if (otherUserIds.length > 0) {
      const blockRows = await this.db
        .select()
        .from(conversationBlocks)
        .where(
          and(
            eq(conversationBlocks.conversationId, conversationId),
            or(
              and(eq(conversationBlocks.blockerUserId, principal.userId), inArray(conversationBlocks.blockedUserId, otherUserIds)),
              and(inArray(conversationBlocks.blockerUserId, otherUserIds), eq(conversationBlocks.blockedUserId, principal.userId)),
            ),
          ),
        )
        .limit(1);
      if (blockRows.length > 0) {
        throw errors.conflict('CONVERSATION_BLOCKED', 'Conversation is blocked');
      }
    }

    if (!this.limiter.allow(`msg:${principal.userId}`, 30, 60_000)) {
      throw errors.tooManyRequests(60);
    }

    const id = randomUUID();
    const now = new Date();
    await this.db.insert(messages).values({
      id,
      conversationId,
      senderUserId: principal.userId,
      body,
      moderationState: 'active',
      clientMessageId: clientMessageId ?? null,
      createdAt: now,
    });
    await this.db
      .update(conversations)
      .set({ updatedAt: now })
      .where(eq(conversations.id, conversationId));
    await this.db
      .insert(messageReads)
      .values({ messageId: id, userId: principal.userId, readAt: now })
      .onConflictDoNothing();

    const convRows = await this.db.select().from(conversations).where(eq(conversations.id, conversationId));
    const conv = convRows[0];
    if (conv?.enquiryId) {
      const enquiryRows = await this.db.select().from(enquiries).where(eq(enquiries.id, conv.enquiryId));
      const enquiry = enquiryRows[0];
      if (enquiry) {
        const senderIsCustomer = enquiry.customerUserId === principal.userId;
        const myPartyIds = new Set(this.activePartyIds(principal));
        const senderIsSellerSide =
          !senderIsCustomer &&
          (myPartyIds.has(enquiry.assignedPartyId) ||
            participantRows.some((p) => p.userId === principal.userId));
        if (senderIsCustomer && enquiry.status === 'responded') {
          await this.db
            .update(enquiries)
            .set({ status: 'awaiting_seller', updatedAt: now })
            .where(eq(enquiries.id, enquiry.id));
        } else if (senderIsSellerSide && (enquiry.status === 'new' || enquiry.status === 'awaiting_seller')) {
          await this.db
            .update(enquiries)
            .set({ status: 'responded', updatedAt: now })
            .where(eq(enquiries.id, enquiry.id));
        }
      }
    }

    await this.audit.record({
      actorUserId: principal.userId,
      action: 'message.sent',
      resourceKind: 'conversation',
      resourceId: conversationId,
      after: { messageId: id },
    });

    const inserted = await this.db.select().from(messages).where(eq(messages.id, id));
    const [serialized] = await this.serializeMessages(inserted, principal);
    return serialized!;
  }

  async markRead(principal: Principal, conversationId: string, upToMessageId?: string) {
    await this.assertParticipant(principal, conversationId);
    const now = new Date();
    let cutoff: Date | null = null;
    if (upToMessageId) {
      const target = await this.db
        .select({ createdAt: messages.createdAt })
        .from(messages)
        .where(and(eq(messages.id, upToMessageId), eq(messages.conversationId, conversationId)))
        .limit(1);
      cutoff = target[0]?.createdAt ?? null;
    }
    const unreadConds = [
      eq(messages.conversationId, conversationId),
      ne(messages.senderUserId, principal.userId),
      isNull(messages.readAt),
      isNull(messages.deletedAt),
    ];
    if (cutoff) unreadConds.push(lte(messages.createdAt, cutoff));
    const unread = await this.db.select({ id: messages.id }).from(messages).where(and(...unreadConds));
    if (unread.length > 0) {
      const ids = unread.map((r) => r.id);
      await this.db
        .update(messages)
        .set({ readAt: now })
        .where(inArray(messages.id, ids));
      await this.db
        .insert(messageReads)
        .values(ids.map((id) => ({ messageId: id, userId: principal.userId, readAt: now })))
        .onConflictDoNothing();
    }
    await this.db
      .update(conversationParticipants)
      .set({ lastReadAt: now })
      .where(
        and(
          eq(conversationParticipants.conversationId, conversationId),
          eq(conversationParticipants.userId, principal.userId),
        ),
      );

    const remainingConds = [
      eq(messages.conversationId, conversationId),
      ne(messages.senderUserId, principal.userId),
      isNull(messages.readAt),
      isNull(messages.deletedAt),
    ];
    const remaining = await this.db.select({ id: messages.id }).from(messages).where(and(...remainingConds));
    return { ok: true as const, unreadCount: remaining.length };
  }

  async setTyping(principal: Principal, conversationId: string): Promise<{ ok: true }> {
    await this.assertParticipant(principal, conversationId);
    this.limiter.allow(`typing:${principal.userId}:${conversationId}`, 30, 60_000);
    const typingUntil = new Date(Date.now() + 10_000);
    await this.db
      .insert(conversationTyping)
      .values({
        conversationId,
        userId: principal.userId,
        typingUntil,
      })
      .onConflictDoUpdate({
        target: [conversationTyping.conversationId, conversationTyping.userId],
        set: { typingUntil },
      });
    return { ok: true };
  }

  async reportMessage(principal: Principal, messageId: string, reason: string) {
    const rows = await this.db.select().from(messages).where(eq(messages.id, messageId));
    const message = rows[0];
    if (!message) throw errors.notFound('Message');
    await this.assertParticipant(principal, message.conversationId);

    const existing = await this.db
      .select({ id: messageReports.id })
      .from(messageReports)
      .where(
        and(
          eq(messageReports.messageId, messageId),
          eq(messageReports.reporterUserId, principal.userId),
          eq(messageReports.status, 'open'),
        ),
      )
      .limit(1);
    if (existing.length > 0) {
      throw errors.conflict('ALREADY_REPORTED', 'You have already reported this message');
    }

    const id = randomUUID();
    await this.db.insert(messageReports).values({
      id,
      messageId,
      conversationId: message.conversationId,
      reporterUserId: principal.userId,
      reason,
      status: 'open',
    });
    if (message.moderationState === 'active') {
      await this.db
        .update(messages)
        .set({ moderationState: 'flagged' })
        .where(eq(messages.id, messageId));
    }
    return { id, status: 'open' as const };
  }

  async deleteMessage(principal: Principal, messageId: string): Promise<{ ok: true }> {
    const rows = await this.db.select().from(messages).where(eq(messages.id, messageId));
    const message = rows[0];
    if (!message) throw errors.notFound('Message');
    const isSender = message.senderUserId === principal.userId;
    if (!isSender && !this.isSupport(principal)) {
      throw errors.forbidden('Only the sender or support staff can delete this message');
    }
    if (!message.deletedAt) {
      await this.db
        .update(messages)
        .set({ deletedAt: new Date() })
        .where(eq(messages.id, messageId));
    }
    return { ok: true };
  }

  async blockConversation(principal: Principal, conversationId: string): Promise<{ blocked: true }> {
    await this.assertParticipant(principal, conversationId);
    const participantRows = await this.db
      .select({ userId: conversationParticipants.userId })
      .from(conversationParticipants)
      .where(eq(conversationParticipants.conversationId, conversationId));
    const otherUserIds = [
      ...new Set(
        participantRows.flatMap((p) => (p.userId && p.userId !== principal.userId ? [p.userId] : [])),
      ),
    ];
    if (otherUserIds.length === 0) {
      throw errors.conflict('NO_DIRECT_USER_TO_BLOCK', 'No direct user to block in this conversation');
    }
    await this.db
      .insert(conversationBlocks)
      .values(
        otherUserIds.map((blockedUserId) => ({
          id: randomUUID(),
          conversationId,
          blockerUserId: principal.userId,
          blockedUserId,
        })),
      )
      .onConflictDoNothing();
    return { blocked: true };
  }

  async unblockConversation(principal: Principal, conversationId: string): Promise<{ blocked: false }> {
    await this.assertParticipant(principal, conversationId);
    await this.db
      .delete(conversationBlocks)
      .where(
        and(
          eq(conversationBlocks.conversationId, conversationId),
          eq(conversationBlocks.blockerUserId, principal.userId),
        ),
      );
    return { blocked: false };
  }

  async setMute(
    principal: Principal,
    conversationId: string,
    muted: boolean,
  ): Promise<{ muted: boolean }> {
    await this.assertParticipant(principal, conversationId);
    if (muted) {
      await this.db
        .insert(conversationMutes)
        .values({ conversationId, userId: principal.userId, mutedUntil: null })
        .onConflictDoUpdate({
          target: [conversationMutes.conversationId, conversationMutes.userId],
          set: { mutedUntil: null },
        });
    } else {
      await this.db
        .delete(conversationMutes)
        .where(
          and(
            eq(conversationMutes.conversationId, conversationId),
            eq(conversationMutes.userId, principal.userId),
          ),
        );
    }
    return { muted };
  }
}
