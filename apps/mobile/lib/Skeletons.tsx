/**
 * Skeleton loading placeholders (mobile mirror of web `components/States.tsx`).
 *
 * Previously every mobile screen showed a bare ActivityIndicator + "Loading…"
 * — the layout jumped when content arrived. These shapes mirror the real
 * cards line-for-line (4/3 media, title/desc/price bars, booking rows,
 * conversation rows, chat bubbles) so arrival causes no shift. A slow shimmer
 * (opacity pulse) runs unless the OS asks for reduced motion.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import { colors, neutral, radius, spacing } from './theme';

function usePulse(): Animated.Value {
  const [opacity] = useState(() => new Animated.Value(0.55));
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (cancelled || reduced) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0.55, duration: 700, useNativeDriver: true }),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [opacity]);
  return opacity;
}

function Bar({ width, height = 14, style }: { width: `${number}%` | number; height?: number; style?: object }) {
  const opacity = usePulse();
  return (
    <Animated.View
      style={[
        styles.bar,
        { width, height, opacity },
        style,
      ]}
    />
  );
}

/** Listing card skeleton: 4/3 media + title + 2 desc lines + price. */
export function ListingCardSkeleton() {
  return (
    <View accessibilityElementsHidden>
      <View style={styles.cardImage} />
      <View style={styles.lines}>
        <Bar width="72%" height={17} />
        <Bar width="100%" height={13} />
        <Bar width="85%" height={13} />
        <Bar width="48%" height={18} />
      </View>
    </View>
  );
}

/** Explore feed while the first page loads. */
export function ListingFeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading listings">
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.feedItem}>
          <ListingCardSkeleton />
        </View>
      ))}
    </View>
  );
}

/** Listing detail skeleton: cover + title + body lines + CTA block. */
export function ListingDetailSkeleton() {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading listing">
      <View style={styles.detailCover} />
      <View style={styles.lines}>
        <Bar width="38%" height={12} />
        <Bar width="88%" height={24} />
        <Bar width="100%" height={14} />
        <Bar width="94%" height={14} />
        <Bar width="70%" height={14} />
      </View>
      <View style={[styles.detailCta, styles.lines]}>
        <Bar width="44%" height={20} />
        <View style={styles.ctaBlock} />
      </View>
    </View>
  );
}

/** Booking / saved row skeleton (account + saved + activity). */
export function RowSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.row}>
          <Bar width="34%" height={16} />
          <Bar width="58%" height={13} />
        </View>
      ))}
    </View>
  );
}

/** Conversation inbox row skeleton: avatar + name + preview + time. */
export function ConversationRowSkeleton({ count = 4 }: { count?: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading conversations">
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.conversationRow}>
          <View style={styles.avatar} />
          <View style={{ flex: 1, gap: spacing.sm }}>
            <Bar width="52%" height={15} />
            <Bar width="82%" height={13} />
          </View>
          <Bar width={44} height={11} />
        </View>
      ))}
    </View>
  );
}

/** Chat thread skeleton: alternating bubbles. */
export function ThreadSkeleton() {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading conversation" style={styles.thread}>
      <Bar width="62%" height={40} style={{ alignSelf: 'flex-start' }} />
      <Bar width="48%" height={34} style={{ alignSelf: 'flex-end' }} />
      <Bar width="70%" height={46} style={{ alignSelf: 'flex-start' }} />
      <Bar width="40%" height={30} style={{ alignSelf: 'flex-end' }} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: neutral[200], borderRadius: radius.xs },
  cardImage: {
    width: '100%',
    aspectRatio: 4 / 3,
    backgroundColor: neutral[100],
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  lines: { gap: spacing.sm, marginTop: spacing.md },
  feedItem: { marginBottom: spacing['2xl'] },
  detailCover: {
    width: '100%',
    aspectRatio: 4 / 3,
    backgroundColor: neutral[100],
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  detailCta: { marginTop: spacing.xl },
  ctaBlock: {
    height: 52,
    backgroundColor: neutral[100],
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  conversationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: neutral[200] },
  thread: { gap: spacing.md, padding: spacing.lg },
});
