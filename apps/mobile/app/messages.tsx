/**
 * Messages inbox (NEW in the APK — previously the messaging system was
 * "missing completely": there was no route, no API calls, and the only way
 * to reach a conversation was the website). Same /conversations contract
 * as web: counterparty, listing title, last message preview, unread count.
 * Polls every 20s while focused; pull-to-refresh too.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { getToken, mobileApi, type MobileConversation } from '../lib/api';
import { getLocale, STRINGS, type Locale } from '../lib/i18n';
import { ConversationRowSkeleton } from '../lib/Skeletons';
import { colors, neutral, radius, spacing } from '../lib/theme';
import { IconAlert, IconMessage } from '../lib/icons';

function timeLabel(iso: string | null | undefined): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

export default function MessagesScreen() {
  const router = useRouter();
  const [rows, setRows] = useState<MobileConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locale, setLocaleState] = useState<Locale>('en');
  const t = STRINGS[locale];
  const sw = locale === 'sw';
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    void getLocale().then(setLocaleState);
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      if (!(await getToken())) {
        router.replace('/login');
        return;
      }
      const data = await mobileApi.conversations();
      if (!aliveRef.current) return;
      setRows(data);
      setError(null);
    } catch (err) {
      if (aliveRef.current) setError(err instanceof Error ? err.message : 'Could not load conversations');
    } finally {
      if (aliveRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [router]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      void load();
    }, 20_000);
    return () => clearInterval(timer);
  }, [load]);

  if (loading) {
    return (
      <View style={styles.container}>
        <Text style={styles.heading}>{t.messages}</Text>
        <ConversationRowSkeleton count={4} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{t.messages}</Text>
      {error ? (
        <View style={styles.errorBox} accessibilityLiveRegion="assertive">
          <IconAlert size={17} color={colors.primary} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {rows.length === 0 ? (
        <View style={styles.empty}>
          <IconMessage size={30} color={colors.primary} />
          <Text style={styles.emptyText}>{t.noConversations}</Text>
          <Link href="/" asChild>
            <Pressable style={styles.browse} accessibilityRole="link" accessibilityLabel={t.explore}>
              <Text style={styles.browseText}>{sw ? 'Vinjari matangazo' : 'Browse listings'}</Text>
            </Pressable>
          </Link>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} colors={[colors.primary]} />}
          renderItem={({ item }) => {
            const unread = item.unreadCount > 0;
            const preview = item.lastMessage?.deleted
              ? sw ? 'Ujumbe umefutwa' : 'Message deleted'
              : item.lastMessage?.body ?? (sw ? 'Hakuna ujumbe bado' : 'No messages yet');
            return (
              <Link href={`/messages/${item.id}`} asChild>
                <Pressable
                  style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
                  accessibilityRole="link"
                  accessibilityLabel={`${item.counterparty.displayName} — ${preview}`}
                >
                  <View style={[styles.avatar, unread ? styles.avatarUnread : null]}>
                    <Text style={styles.avatarText}>
                      {item.counterparty.displayName.trim().charAt(0).toUpperCase() || '?'}
                    </Text>
                  </View>
                  <View style={styles.rowBody}>
                    <View style={styles.rowTop}>
                      <Text style={[styles.name, unread ? styles.nameUnread : null]} numberOfLines={1}>
                        {item.counterparty.displayName}
                      </Text>
                      <Text style={styles.time}>{timeLabel(item.lastMessage?.createdAt ?? item.updatedAt)}</Text>
                    </View>
                    <Text style={[styles.preview, unread ? styles.previewUnread : null]} numberOfLines={1}>
                      {preview}
                    </Text>
                    {item.listingTitle ? (
                      <Text style={styles.listing} numberOfLines={1}>{item.listingTitle}</Text>
                    ) : null}
                  </View>
                  {unread ? (
                    <View style={styles.unreadBadge} accessibilityLabel={`${item.unreadCount} unread`}>
                      <Text style={styles.unreadText}>{item.unreadCount > 99 ? '99+' : item.unreadCount}</Text>
                    </View>
                  ) : null}
                </Pressable>
              </Link>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.page, paddingHorizontal: spacing.lg, paddingTop: spacing['2xl'] },
  heading: { fontSize: 24, fontWeight: '800', color: colors.text, marginBottom: spacing.lg },
  empty: { alignItems: 'center', padding: spacing['2xl'], gap: spacing.md },
  emptyText: { fontSize: 15, lineHeight: 22, color: colors.textSecondary, textAlign: 'center' },
  browse: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  browseText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    minHeight: 64,
  },
  rowPressed: { opacity: 0.75 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: neutral[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarUnread: { backgroundColor: colors.primary },
  avatarText: { fontSize: 18, fontWeight: '800', color: colors.primary },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  rowTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
  name: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.text },
  nameUnread: { fontWeight: '800' },
  time: { fontSize: 12, color: colors.textMuted },
  preview: { fontSize: 14, color: colors.textSecondary },
  previewUnread: { color: colors.text, fontWeight: '600' },
  listing: { fontSize: 12, color: colors.textMuted },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: '#FDEEEE',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  errorText: { flex: 1, color: '#C43D3D', fontWeight: '600', lineHeight: 20 },
});
