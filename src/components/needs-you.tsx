import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { useUpdateItem } from '@/data/mutations';
import type { AttentionCard } from '@/domain/attention';
import { dismissCard } from '@/lib/dismissed-cards';
import { toAppError } from '@/lib/errors';
import { colors, fonts, radius, space, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { openItem } from './ProductRow';
import { Notice } from './ui';

const ICON: Record<AttentionCard['kind'], IconName> = { expires: 'clock', openIt: 'jar', buyAgain: 'repeat', lent: 'arrowRight', catalogued: 'star' };

/** How much of the next card shows at the right edge, so it's clear there are more. */
const PEEK = 28;
const GAP = 8;

/**
 * "Needs you": black cards above the shelf, most pressing first. Swipe sideways to see
 * them all; the next card peeks in at the edge. Each has its one-tap answer and Later.
 * Answering saves at once; Later hides it on this device until its situation changes.
 * After the last one is cleared, "All caught up" shows until you leave Home. Tapping
 * the words opens the product.
 */
export function NeedsCard({ cards }: { cards: readonly AttentionCard[] }) {
  const update = useUpdateItem();
  // Whether something was cleared on this visit, so "All caught up" only follows real work.
  const [cleared, setCleared] = useState(false);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);

  if (cards.length === 0) {
    return cleared ? (
      <View style={styles.caughtUp} accessibilityLiveRegion="polite">
        <Icon name="check" size={18} strokeWidth={2} />
        <Text style={styles.caughtUpText}>All caught up</Text>
      </View>
    ) : null;
  }

  const many = cards.length > 1;
  const cardWidth = many ? Math.max(width - PEEK, 0) : width;
  const step = cardWidth + GAP;
  const current = Math.min(index, cards.length - 1);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (step <= 0) return;
    const i = Math.round(e.nativeEvent.contentOffset.x / step);
    if (i !== index) setIndex(i);
  };

  const done = () => setCleared(true);

  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={step}
          snapToAlignment="start"
          decelerationRate="fast"
          disableIntervalMomentum
          onScroll={onScroll}
          scrollEventThrottle={32}
          scrollEnabled={many}
          contentContainerStyle={styles.row}
        >
          {cards.map((card, i) => (
            <View key={card.id} style={{ width: cardWidth }}>
              <OneCard card={card} position={i + 1} total={cards.length} update={update} onDone={done} />
            </View>
          ))}
        </ScrollView>
      ) : null}
      {many ? (
        <View style={styles.dots} accessible={false} importantForAccessibility="no-hide-descendants">
          {cards.map((c, i) => (
            <View key={c.id} style={[styles.dot, i === current && styles.dotOn]} />
          ))}
        </View>
      ) : null}
      {update.isError ? <Notice>{toAppError(update.error).message}</Notice> : null}
    </View>
  );
}

function OneCard({
  card,
  position,
  total,
  update,
  onDone,
}: {
  card: AttentionCard;
  position: number;
  total: number;
  update: ReturnType<typeof useUpdateItem>;
  onDone: () => void;
}) {
  const save = (patch: AttentionCard['action']['patch']) =>
    update.mutate({ id: card.itemId, version: card.itemVersion, patch }, { onSuccess: onDone });
  const act = () => {
    if (card.action.open) {
      dismissCard(card.id);
      onDone();
      openItem(card.itemId);
      return;
    }
    save(card.action.patch);
  };
  const later = () => {
    dismissCard(card.id);
    onDone();
  };
  const busy = update.isPending && update.variables?.id === card.itemId;
  const pager = total > 1 ? `${position} of ${total}` : null;

  return (
    <View style={styles.card} accessibilityLabel={`Needs you, ${pager ?? 'one thing'}`}>
      <View style={styles.iconBox}>
        <Icon name={ICON[card.kind]} size={22} strokeWidth={1.8} color={colors.ground} />
      </View>
      <View style={styles.flex}>
        <Pressable
          onPress={() => openItem(card.itemId)}
          accessibilityRole="button"
          accessibilityLabel={`${card.title}. ${card.body}. Opens the product.`}
          style={({ pressed }) => [styles.flex, pressed && styles.pressed]}
        >
          <View style={styles.headRow}>
            <Text style={styles.kicker}>{card.kicker}</Text>
            {pager ? <Text style={styles.pager}>{pager}</Text> : null}
          </View>
          <Text style={styles.title}>{card.title}</Text>
          <Text style={styles.body}>{card.body}</Text>
        </Pressable>
        <View style={styles.actions}>
          <Pressable
            onPress={act}
            disabled={busy}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
          >
            {busy ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.primaryLabel}>{card.action.label}</Text>}
          </Pressable>
          {card.second ? (
            <Pressable
              onPress={() => save(card.second!.patch)}
              disabled={busy}
              accessibilityRole="button"
              style={({ pressed }) => [styles.later, pressed && styles.pressed]}
            >
              <Text style={styles.laterLabel}>{card.second.label}</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={later}
            accessibilityRole="button"
            accessibilityLabel={`${card.laterLabel}: ${card.title}`}
            style={({ pressed }) => [styles.later, pressed && styles.pressed]}
          >
            <Text style={styles.laterLabel}>{card.laterLabel}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  wrap: { gap: 10 },
  row: { gap: GAP, alignItems: 'stretch' },
  card: { flex: 1, flexDirection: 'row', gap: 14, borderRadius: radius.card, backgroundColor: colors.ink, paddingTop: 18, paddingHorizontal: 18, paddingBottom: 14 },
  iconBox: { width: 46, height: 46, borderRadius: 12, backgroundColor: 'rgba(255, 255, 255, 0.1)', alignItems: 'center', justifyContent: 'center' },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm },
  kicker: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 0.9, color: colors.onInkSoft },
  pager: { ...text.small, color: colors.onInkSoft },
  title: { ...text.section, color: colors.ground, marginTop: 4 },
  body: { ...text.caption, color: colors.onInkSoft, marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 14 },
  primary: { minHeight: 38, paddingHorizontal: space.lg, borderRadius: 19, backgroundColor: colors.ground, justifyContent: 'center' },
  primaryLabel: { ...text.name, color: colors.ink },
  later: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  laterLabel: { ...text.caption, color: colors.ground },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ledge },
  dotOn: { width: 18, backgroundColor: colors.ink },
  caughtUp: { minHeight: 56, borderRadius: 16, backgroundColor: colors.wash, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: space.lg },
  caughtUpText: { ...text.bodySm, color: colors.inkHand },
});
