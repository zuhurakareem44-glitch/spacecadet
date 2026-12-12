/**
 * Conversation thread (NEW in the APK): the same polling contract as web —
 * load thread, mark read, poll for new messages every 4s, send with an
 * optimistic bubble + clientMessageId dedupe. Blocked state is honest:
 * when blocked, sending is disabled with an explanation, never a fake send.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getToken, mobileApi, type MobileThread, type MobileThreadMessage } from '../../lib/api';
import { getLocale, STRINGS, type Locale } from '../../lib/i18n';
import { ThreadSkeleton } from '../../lib/Skeletons';
import { brand, colors, neutral, radius, semantic, spacing } from '../../lib/theme';
import { IconAlert, IconSend } from '../../lib/icons';

interface Bubble extends MobileThreadMessage {
  pending?: boolean;
  failed?: boolean;
}

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [thread, setThread] = useState<MobileThread | null>(null);
  const [messages, setMessages] = useState<Bubble[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locale, setLocaleState] = useState<Locale>('en');
  const t = STRINGS[locale];
  const sw = locale === 'sw';
  const insets = useSafeAreaInsets();
  const aliveRef = useRef(true);
  const lastSeenRef = useRef<string>('1970-01-01T00:00:00.000Z');
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    void getLocale().then(setLocaleState);
    return () => {
      aliveRef.current = false;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  const applyMessages = useCallback((incoming: MobileThreadMessage[], replace = false) => {
    setMessages((prev) => {
      const byId = new Map<string, Bubble>();
      const base = replace ? [] : prev.filter((m) => !m.pending && !m.failed);
      for (const m of base) byId.set(m.id, m);
      for (const m of incoming) byId.set(m.id, m);
      const pending = prev.filter((m) => m.pending || m.failed);
      const merged = [...byId.values(), ...pending].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
      return merged;
    });
    for (const m of incoming) {
      if (new Date(m.createdAt).getTime() > new Date(lastSeenRef.current).getTime()) {
        lastSeenRef.current = m.createdAt;
      }
    }
  }, []);

  const load = useCallback(async () => {
    try {
      if (!(await getToken())) {
        router.replace('/login');
        return;
      }
      const data = await mobileApi.getConversation(String(id));
      if (!aliveRef.current) return;
      setThread(data);
      applyMessages(data.messages, true);
      void mobileApi.markConversationRead(String(id)).catch(() => undefined);
      setError(null);
    } catch (err) {
      if (aliveRef.current) setError(err instanceof Error ? err.message : 'Could not load this conversation');
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, [id, router, applyMessages]);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll for new messages (same 4s cadence as web).
  useEffect(() => {
    const timer = setInterval(() => {
      void (async () => {
        try {
          const fresh = await mobileApi.pollMessages(String(id), lastSeenRef.current);
          if (!aliveRef.current || fresh.length === 0) return;
          applyMessages(fresh);
          const hasTheirs = fresh.some((m) => !m.mine);
          if (hasTheirs) void mobileApi.markConversationRead(String(id)).catch(() => undefined);
        } catch {
          /* transient poll failure — next tick retries */
        }
      })();
    }, 4000);
    return () => clearInterval(timer);
  }, [id, applyMessages]);

  function onDraftChange(text: string) {
    setDraft(text);
    if (text.length === 0) return;
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      void mobileApi.pingTyping(String(id)).catch(() => undefined);
    }, 800);
  }

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    const clientMessageId = `mobile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimistic: Bubble = {
      id: clientMessageId,
      conversationId: String(id),
      senderUserId: '',
      senderDisplayName: '',
      body,
      deleted: false,
      clientMessageId,
      mine: true,
      createdAt: new Date().toISOString(),
      pending: true,
    };
    setMessages((prev) => [...prev, optimistic]);
    setDraft('');
    setSending(true);
    setError(null);
    try {
      const saved = await mobileApi.sendMessage(String(id), body, clientMessageId);
      setMessages((prev) =>
        prev.map((m) => (m.id === clientMessageId ? { ...saved, pending: false } : m)),
      );
      if (new Date(saved.createdAt).getTime() > new Date(lastSeenRef.current).getTime()) {
        lastSeenRef.current = saved.createdAt;
      }
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) => (m.id === clientMessageId ? { ...m, pending: false, failed: true } : m)),
      );
      setError(err instanceof Error ? err.message : 'Could not send — tap your message to retry');
    } finally {
      setSending(false);
    }
  }

  async function retry(bubble: Bubble) {
    if (!bubble.failed) return;
    setMessages((prev) =>
      prev.map((m) => (m.id === bubble.id ? { ...m, failed: false, pending: true } : m)),
    );
    try {
      const saved = await mobileApi.sendMessage(String(id), bubble.body, bubble.clientMessageId ?? undefined);
      setMessages((prev) => prev.map((m) => (m.id === bubble.id ? { ...saved, pending: false } : m)));
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) => (m.id === bubble.id ? { ...m, pending: false, failed: true } : m)),
      );
      setError(err instanceof Error ? err.message : 'Could not send');
    }
  }

  if (loading) {
    return (
      <View style={styles.container}>
        <ThreadSkeleton />
      </View>
    );
  }
  if (!thread) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText} accessibilityLiveRegion="assertive">
          {error ?? 'Conversation not found'}
        </Text>
      </View>
    );
  }

  const counterparty = thread.participants.find((p) => p.role !== 'customer') ?? thread.participants[0];
  const blocked = thread.blockedByMe || thread.iAmBlocked;

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.headerBar, { paddingTop: Math.max(insets.top, spacing.sm) }]}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed ? styles.backPressed : null]}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/messages'))}
          accessibilityRole="button"
          accessibilityLabel={sw ? 'Nyuma kwenye ujumbe' : 'Back to messages'}
        >
          <Text style={styles.backChevron}>‹</Text>
        </Pressable>
        <Text style={styles.headerBarTitle} numberOfLines={1}>
          {sw ? 'Mazungumzo' : 'Conversation'}
        </Text>
      </View>
      <View style={styles.header}>
        <Text style={styles.headerName} numberOfLines={1}>
          {counterparty?.displayName ?? (sw ? 'Muuzaji' : 'Seller')}
        </Text>
        {thread.otherTyping ? (
          <Text style={styles.typing} accessibilityLiveRegion="polite">{t.onlineNow}</Text>
        ) : thread.listing?.title ? (
          <Text style={styles.headerListing} numberOfLines={1}>{thread.listing.title}</Text>
        ) : null}
      </View>

      {error ? (
        <View style={styles.errorBox} accessibilityLiveRegion="assertive">
          <IconAlert size={16} color={semantic.danger} />
          <Text style={styles.errorInline}>{error}</Text>
        </View>
      ) : null}

      <FlatList
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.bubbleList}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => void retry(item)}
            disabled={!item.failed}
            accessibilityRole={item.failed ? 'button' : undefined}
            accessibilityLabel={item.failed ? `${item.body} — ${sw ? 'gusa kujaribu tena' : 'tap to retry'}` : item.body}
            style={item.mine ? styles.bubbleMineWrap : styles.bubbleTheirsWrap}
          >
            <View style={[styles.bubble, item.mine ? styles.bubbleMine : styles.bubbleTheirs, item.failed ? styles.bubbleFailed : null]}>
              <Text style={[styles.bubbleText, item.mine ? styles.bubbleTextMine : null]}>
                {item.deleted ? (sw ? 'Ujumbe umefutwa' : 'Message deleted') : item.body}
              </Text>
            </View>
            {item.pending ? (
              <Text style={styles.pendingLabel}>{sw ? 'Inatuma…' : 'Sending…'}</Text>
            ) : item.failed ? (
              <Text style={styles.failedLabel}>{sw ? 'Imeshindwa — gusa kujaribu tena' : 'Failed — tap to retry'}</Text>
            ) : null}
          </Pressable>
        )}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            {sw ? 'Hakuna ujumbe bado. Andika wa kwanza hapa chini.' : 'No messages yet. Write the first one below.'}
          </Text>
        }
      />

      {blocked ? (
        <View style={styles.blockedBox}>
          <Text style={styles.blockedText}>
            {thread.iAmBlocked
              ? sw ? 'Muuzaji amezuia mazungumzo haya. Huwezi kutuma ujumbe.' : 'The seller has blocked this conversation. You cannot send messages.'
              : sw ? 'Umezua mazungumzo haya. Ondoa zuio kwenye wavuti kutuma tena.' : 'You blocked this conversation. Unblock on the website to send again.'}
          </Text>
        </View>
      ) : (
        <View style={styles.composer}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={onDraftChange}
            placeholder={t.typeMessage}
            placeholderTextColor={neutral[500]}
            accessibilityLabel={t.typeMessage}
            multiline
            maxLength={5000}
          />
          <Pressable
            style={({ pressed }) => [styles.sendBtn, pressed ? styles.sendPressed : null, draft.trim() === '' || sending ? styles.sendDisabled : null]}
            onPress={() => void send()}
            disabled={draft.trim() === '' || sending}
            accessibilityRole="button"
            accessibilityState={{ disabled: draft.trim() === '' || sending }}
            accessibilityLabel={t.send}
          >
            <IconSend size={19} color="#FFFFFF" />
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  backPressed: { opacity: 0.7 },
  backChevron: { fontSize: 30, lineHeight: 32, color: colors.primary, fontWeight: '700' },
  headerBarTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  header: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headerName: { fontSize: 17, fontWeight: '800', color: colors.text },
  headerListing: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  typing: { fontSize: 13, color: colors.primary, fontWeight: '600', marginTop: 2 },
  bubbleList: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xl },
  bubbleMineWrap: { alignSelf: 'flex-end', maxWidth: '82%' },
  bubbleTheirsWrap: { alignSelf: 'flex-start', maxWidth: '82%' },
  bubble: { borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  bubbleMine: { backgroundColor: brand.forest },
  bubbleTheirs: { backgroundColor: neutral[100] },
  bubbleFailed: { backgroundColor: semantic.dangerSoft, borderWidth: 1, borderColor: semantic.danger },
  bubbleText: { fontSize: 15, lineHeight: 21, color: colors.text },
  bubbleTextMine: { color: '#FFFFFF' },
  pendingLabel: { fontSize: 11, color: colors.textMuted, marginTop: 3, textAlign: 'right' },
  failedLabel: { fontSize: 11, color: semantic.danger, fontWeight: '700', marginTop: 3, textAlign: 'right' },
  emptyText: { textAlign: 'center', color: colors.textMuted, marginTop: spacing['3xl'], fontSize: 15 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
    maxHeight: 120,
    backgroundColor: colors.surface,
  },
  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendPressed: { backgroundColor: colors.primaryHover },
  sendDisabled: { opacity: 0.45 },
  blockedBox: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: semantic.warningSoft,
  },
  blockedText: { color: '#7C4A08', fontSize: 14, lineHeight: 20, textAlign: 'center' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: semantic.dangerSoft,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  errorInline: { flex: 1, color: semantic.danger, fontWeight: '600', fontSize: 14, lineHeight: 19 },
  errorText: { color: semantic.danger, fontWeight: '600', padding: spacing.lg, lineHeight: 21 },
});
