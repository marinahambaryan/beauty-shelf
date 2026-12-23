import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import { imageSource } from '@/lib/image-source';
import { ActivityIndicator, Animated, Easing, LayoutAnimation, Pressable, StyleSheet, Text, View } from 'react-native';

import { useCombineEntries, useUpdateItem } from '@/data/mutations';
import type { AttentionCard } from '@/domain/attention';
import { dismissCard } from '@/lib/dismissed-cards';
import { toAppError } from '@/lib/errors';
import { useReduceMotion } from '@/lib/reduce-motion';
import { colors, fonts, radius, space, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { openItem } from './ProductRow';
import { Bottle } from './shelf';
import { Notice } from './ui';

/** The product's tile on the card. */
const PICTURE = { w: 56, h: 72 };

const ICON: Record<AttentionCard['kind'], IconName> = { expires: 'clock', openIt: 'jar', buyAgain: 'repeat', lent: 'arrowRight', catalogued: 'star', twice: 'repeat' };

/**
 * "Needs you", one at a time (option E): a black card above the shelf with the most
 * pressing reminder, its one-tap answer and Later. The product's picture says which one,
 * a small badge on it what kind of reminder, and two short lines what's happening. Answering saves at once; Later hides
 * it on this device until its situation changes. The next one takes its place; after
 * the last, "All caught up" shows until you leave Home. Tapping the words opens the product.
 */
export function NeedsCard({ cards }: { cards: readonly AttentionCard[] }) {
  const update = useUpdateItem();
  const combine = useCombineEntries();
  // Whether something was cleared on this visit, so "All caught up" only follows real work.
  const [cleared, setCleared] = useState(false);
  const card = cards[0];

  if (!card) {
    return cleared ? <CaughtUp onGone={() => setCleared(false)} /> : null;
  }

  const save = (patch: AttentionCard['action']['patch']) =>
    update.mutate({ id: card.itemId, version: card.itemVersion, patch }, { onSuccess: () => setCleared(true) });
  const act = () => {
    if (card.action.open) {
      dismissCard(card.id);
      setCleared(true);
      openItem(card.itemId);
      return;
    }
    if (card.action.combine) {
      combine.mutate({ keepId: card.itemId, dropId: card.action.combine.dropId }, { onSuccess: () => setCleared(true) });
      return;
    }
    save(card.action.patch);
  };
  const later = () => {
    dismissCard(card.id);
    setCleared(true);
  };
  const busy = (update.isPending && update.variables?.id === card.itemId) || (combine.isPending && combine.variables?.keepId === card.itemId);

  return (
    <View style={styles.wrap}>
      <View style={styles.card} accessibilityLabel={`Needs you, ${cards.length === 1 ? 'one thing' : `1 of ${cards.length}`}`}>
        <Pressable
          onPress={() => openItem(card.itemId)}
          accessibilityRole="button"
          accessibilityLabel={`${card.title}. ${card.body}. Opens the product.`}
          style={({ pressed }) => [styles.top, pressed && styles.pressed]}
        >
          <View style={styles.picture} accessible={false} importantForAccessibility="no-hide-descendants">
            <View style={styles.pictureClip}>
              {card.imageUrl ? (
                <Image source={imageSource(card.imageUrl)} style={styles.photo} contentFit="contain" transition={150} />
              ) : (
                <Bottle uri={null} category={card.category} name={card.name} scale={0.62} />
              )}
            </View>
            <View style={styles.badge}>
              <Icon name={ICON[card.kind]} size={13} strokeWidth={2.2} color={colors.ground} />
            </View>
          </View>
          <View style={styles.flex}>
            <View style={styles.headRow}>
              <Text style={styles.headline} numberOfLines={2}>
                {card.headline}
              </Text>
              {cards.length > 1 ? <Text style={styles.pager}>{`1 of ${cards.length}`}</Text> : null}
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {card.name}
            </Text>
          </View>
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
      {cards.length > 1 ? (
        <View style={styles.dots} accessible={false} importantForAccessibility="no-hide-descendants">
          {cards.map((c, i) => (
            <View key={c.id} style={[styles.dot, i === 0 && styles.dotOn]} />
          ))}
        </View>
      ) : null}
      {update.isError ? <Notice>{toAppError(update.error).message}</Notice> : null}
    </View>
  );
}

/** How long "All caught up" stays before it fades and the shelf moves up into its place (30 Nov). */
const CAUGHT_UP_MS = 3000;

/** A small "done" moment after the last reminder: it shows for a few seconds, then fades; a tap hides it at once. */
function CaughtUp({ onGone }: { onGone: () => void }) {
  const reduce = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const hide = () => {
    if (reduce) return onGone();
    Animated.timing(opacity, { toValue: 0, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => {
      LayoutAnimation.configureNext({ duration: 220, update: { type: 'easeInEaseOut' }, delete: { type: 'easeInEaseOut', property: 'opacity' } });
      onGone();
    });
  };
  useEffect(() => {
    const timer = setTimeout(hide, CAUGHT_UP_MS);
    return () => clearTimeout(timer);
    // Runs once, when it appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View style={{ opacity }}>
      <Pressable onPress={hide} accessibilityRole="button" accessibilityLabel="All caught up. Hide" accessibilityLiveRegion="polite" style={styles.caughtUp}>
        <Icon name="check" size={18} strokeWidth={2} />
        <Text style={styles.caughtUpText}>All caught up</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  wrap: { gap: 10 },
  card: { borderRadius: radius.card, backgroundColor: colors.ink, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 12 },
  top: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  // The product on a small white card, with the reminder's icon as a badge on its corner.
  picture: { width: PICTURE.w, height: PICTURE.h },
  pictureClip: { flex: 1, borderRadius: 12, backgroundColor: colors.ground, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 },
  photo: { position: 'absolute', top: 2, left: 2, right: 2, bottom: 2 },
  badge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.ink,
    borderWidth: 2,
    borderColor: colors.ground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  headline: { flex: 1, fontFamily: fonts.bold, fontSize: 20, lineHeight: 24, letterSpacing: -0.3, color: colors.ground },
  pager: { ...text.small, color: colors.onInkSoft, marginTop: 3 },
  name: { ...text.caption, color: colors.onInkSoft, marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 12, marginLeft: PICTURE.w + 14 },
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
