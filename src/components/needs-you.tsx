import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Animated, Easing, LayoutAnimation, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { useCombineEntries, useUpdateItem } from '@/data/mutations';
import type { AttentionCard } from '@/domain/attention';
import type { ItemPatch } from '@/domain/library';
import { dismissCard } from '@/lib/dismissed-cards';
import { changedElsewhere, toAppError } from '@/lib/errors';
import { showToast } from '@/lib/toast';
import { useReduceMotion } from '@/lib/reduce-motion';
import { colors, fonts, radius, space, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { ProductPhoto } from './product-photo';
import { openItem } from './ProductRow';
import { Bottle } from './shelf';
import { Notice } from './ui';
import { Text, TEXT_GROWS_LITTLE } from './text';

/** Ends with one full stop, or the mark it already has. */
const sentence = (text: string) => (/[.?!]$/.test(text) ? text : `${text}.`);

/** A sideways move this long, or a flick, goes to the next reminder. */
const PAGE_AT = 56;
const native = process.env.EXPO_OS !== 'web';

/** The product's tile on the card. */
const PICTURE = { w: 56, h: 72 };

const ICON: Record<AttentionCard['kind'], IconName> = { expires: 'clock', openIt: 'jar', buyAgain: 'repeat', lent: 'arrowRight', catalogued: 'star', twice: 'repeat' };

/**
 * "Needs you", one at a time (option E): a black card above the shelf with the most
 * pressing reminder, its one-tap answer and Later. The product's picture says which one,
 * a small badge on it what kind of reminder, and two short lines what's happening. Answering saves at once; Later hides
 * it on this device until its situation changes. The next one takes its place; after
 * the last, "All caught up" shows until you leave Home. Tapping the words opens the product;
 * swiping sideways looks through the others.
 */
export function NeedsCard({
  cards,
  beforeAnswer,
  onHidden,
}: {
  cards: readonly AttentionCard[];
  /** Called as an answer starts to save; what it returns runs once saved, with the new version (Undo). */
  beforeAnswer?: (card: AttentionCard, patch: ItemPatch) => ((version: number) => void) | undefined;
  /** A card was put off, not answered (Later, Skip, Still using it, Keep both). */
  onHidden?: (card: AttentionCard) => void;
}) {
  const update = useUpdateItem();
  const combine = useCombineEntries();
  // Whether something was cleared on this visit, so "All caught up" only follows real work.
  const [cleared, setCleared] = useState(false);
  // Answering or putting one off brings the next into its place; after the last, back to the first.
  const [at, setAt] = useState(0);
  const index = at < cards.length ? at : 0;
  const card = cards[index];
  const reduceMotion = useReduceMotion();
  const [x] = useState(() => new Animated.Value(0));
  const width = useRef(0);

  const goTo = (to: number) => {
    const next = cards[to];
    if (!next) return;
    setAt(to);
    AccessibilityInfo.announceForAccessibility(`${to + 1} of ${cards.length}. ${next.title}`);
  };
  const letGo = (dx: number, vx: number) => {
    const by = dx < -PAGE_AT || (vx < -0.5 && dx < 0) ? 1 : dx > PAGE_AT || (vx > 0.5 && dx > 0) ? -1 : 0;
    if (!by || !cards[index + by]) {
      Animated.spring(x, { toValue: 0, useNativeDriver: native, bounciness: 0, speed: 18 }).start();
      return;
    }
    if (reduceMotion) {
      x.setValue(0);
      goTo(index + by);
      return;
    }
    Animated.timing(x, { toValue: -by * width.current, duration: 140, useNativeDriver: native }).start(() => {
      goTo(index + by);
      x.setValue(by * width.current);
      Animated.timing(x, { toValue: 0, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: native }).start();
    });
  };
  const slide = (dx: number) => {
    if (reduceMotion) return;
    // Nothing that way: it gives a little and comes back.
    x.setValue(cards[index + (dx < 0 ? 1 : -1)] ? dx : dx / 5);
  };
  const latest = useRef({ slide, letGo });
  useLayoutEffect(() => {
    latest.current = { slide, letGo };
  });
  // Taken from the buttons under it as soon as a move is sideways, so a swipe never counts as a
  // tap; up and down still scroll the page. The handlers only read the refs during a touch.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => latest.current.slide(g.dx),
      onPanResponderRelease: (_e, g) => latest.current.letGo(g.dx, g.vx),
      onPanResponderTerminate: () => latest.current.letGo(0, 0),
    }),
  );

  if (!card) {
    return cleared ? <CaughtUp onGone={() => setCleared(false)} /> : null;
  }

  // These wait on the save itself: the card can be gone from Home before mutate's own callbacks run.
  const save = (patch: AttentionCard['action']['patch']) => {
    const saved = beforeAnswer?.(card, patch);
    update.mutateAsync({ id: card.itemId, version: card.itemVersion, patch }).then(
      (version) => {
        setCleared(true);
        saved?.(version);
      },
      // The newer version may not need this card any more: it would go as if this had worked, with
      // another product's card in its place, so say which one this was.
      (e) => (changedElsewhere(e) ? showToast(`${card.name} changed on another device, so this wasn’t saved.`) : undefined),
    );
  };
  const askCombine = ({ dropId, loses }: { dropId: string; loses: string }) => {
    const go = () => combine.mutateAsync({ keepId: card.itemId, dropId }).then(() => setCleared(true), () => undefined);
    if (process.env.EXPO_OS === 'web') {
      if (globalThis.confirm?.(`Make them one? ${loses}`)) go();
      return;
    }
    Alert.alert('Make them one?', loses, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Make it one', style: 'destructive', onPress: go },
    ]);
  };
  const act = () => {
    if (card.action.open) {
      dismissCard(card.id);
      setCleared(true);
      openItem(card.itemId);
      return;
    }
    if (card.action.combine) {
      askCombine(card.action.combine);
      return;
    }
    save(card.action.patch);
  };
  const later = () => {
    dismissCard(card.id);
    setCleared(true);
    onHidden?.(card);
  };
  const busy = (update.isPending && update.variables?.id === card.itemId) || (combine.isPending && combine.variables?.keepId === card.itemId);
  // Only under the card it's about, not under the one you swiped to.
  // Changed elsewhere is said over the page (above), not here too.
  const error =
    update.isError && update.variables?.id === card.itemId
      ? update.error
      : combine.isError && combine.variables?.keepId === card.itemId
        ? combine.error
        : null;

  return (
    <View style={styles.wrap}>
      <Animated.View
        style={[styles.card, { transform: [{ translateX: x }] }]}
        onLayout={(e) => {
          width.current = e.nativeEvent.layout.width;
        }}
        accessibilityLabel={`Needs you, ${cards.length === 1 ? 'one thing' : `${index + 1} of ${cards.length}`}`}
        {...pan.panHandlers}
      >
        <Pressable
          onPress={() => openItem(card.itemId)}
          accessibilityRole="button"
          accessibilityLabel={`${sentence(card.title)} ${sentence(card.body)} Opens the product.${cards.length > 1 ? ` ${index + 1} of ${cards.length}.` : ''}`}
          accessibilityActions={[
            ...(index < cards.length - 1 ? [{ name: 'next', label: 'Next reminder' }] : []),
            ...(index > 0 ? [{ name: 'previous', label: 'Previous reminder' }] : []),
          ]}
          onAccessibilityAction={(e) => goTo(index + (e.nativeEvent.actionName === 'next' ? 1 : -1))}
          style={({ pressed }) => [styles.top, pressed && styles.pressed]}
        >
          <View style={styles.picture} accessible={false} importantForAccessibility="no-hide-descendants">
            <View style={styles.pictureClip}>
              {card.imageUrl ? (
                <ProductPhoto uri={card.imageUrl} style={styles.photo} fallback={<Bottle uri={null} category={card.category} name={card.name} scale={0.62} />} />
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
              {cards.length > 1 ? <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.pager}>{`${index + 1} of ${cards.length}`}</Text> : null}
            </View>
            <Text style={styles.name} numberOfLines={2}>
              {card.name}
            </Text>
          </View>
        </Pressable>
        <View style={[styles.actions, card.second ? styles.actionsWide : null]}>
            <Pressable
              onPress={act}
              disabled={busy}
              accessibilityRole="button"
              style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
            >
              {busy ? <ActivityIndicator color={colors.ink} /> : <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.primaryLabel}>{card.action.label}</Text>}
            </Pressable>
            {card.second ? (
              <Pressable
                onPress={() => save(card.second!.patch)}
                disabled={busy}
                accessibilityRole="button"
                style={({ pressed }) => [styles.later, card.second ? styles.laterClose : null, pressed && styles.pressed]}
              >
                <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.laterLabel}>{card.second.label}</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={later}
              accessibilityRole="button"
              accessibilityLabel={`${card.laterLabel}: ${card.title}`}
              style={({ pressed }) => [styles.later, card.second ? styles.laterClose : null, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.laterLabel}>{card.laterLabel}</Text>
            </Pressable>
        </View>
      </Animated.View>
      {cards.length > 1 ? (
        <View style={styles.dots} accessible={false} importantForAccessibility="no-hide-descendants">
          {cards.map((c, i) => (
            <View key={c.id} style={[styles.dot, i === index && styles.dotOn]} />
          ))}
        </View>
      ) : null}
      {error && !(update.isError && changedElsewhere(error)) ? <Notice>{toAppError(error).message}</Notice> : null}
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
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.caughtUpText}>All caught up</Text>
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
  // Three answers: from the card's edge and closer together, so they stay on one row and every card is as tall.
  actionsWide: { marginLeft: 0, gap: 2 },
  laterClose: { paddingHorizontal: 8 },
  primary: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: 22, backgroundColor: colors.ground, justifyContent: 'center' },
  primaryLabel: { ...text.name, color: colors.ink },
  later: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  laterLabel: { ...text.caption, color: colors.ground },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ledge },
  dotOn: { width: 18, backgroundColor: colors.ink },
  caughtUp: { minHeight: 56, borderRadius: 16, backgroundColor: colors.wash, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: space.lg },
  caughtUpText: { ...text.bodySm, color: colors.inkHand },
});
