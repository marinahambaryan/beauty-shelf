import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useUpdateItem } from '@/data/mutations';
import type { AttentionCard } from '@/domain/attention';
import { dismissCard } from '@/lib/dismissed-cards';
import { toAppError } from '@/lib/errors';
import { colors, fonts, space } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { openItem } from './ProductRow';
import { Notice } from './ui';

const ICON: Record<AttentionCard['kind'], IconName> = { expires: 'clock', openIt: 'jar', buyAgain: 'repeat', lent: 'arrowRight', catalogued: 'star' };
const SOFT = 'rgba(255, 255, 255, 0.72)';

/**
 * "Needs you", one at a time (option E): a black card above the shelf with the most
 * pressing reminder, its one-tap answer and Later. Answering saves at once; Later hides
 * it on this device until its situation changes. The next one takes its place; after
 * the last, "All caught up" shows until you leave Home. Tapping the words opens the product.
 */
export function NeedsCard({ cards }: { cards: readonly AttentionCard[] }) {
  const update = useUpdateItem();
  // Whether something was cleared on this visit, so "All caught up" only follows real work.
  const [cleared, setCleared] = useState(false);
  const card = cards[0];

  if (!card) {
    return cleared ? (
      <View style={styles.caughtUp} accessibilityLiveRegion="polite">
        <Icon name="check" size={18} strokeWidth={2} />
        <Text style={styles.caughtUpText}>All caught up</Text>
      </View>
    ) : null;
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
    save(card.action.patch);
  };
  const later = () => {
    dismissCard(card.id);
    setCleared(true);
  };
  const busy = update.isPending && update.variables?.id === card.itemId;

  return (
    <View style={styles.wrap}>
      <View style={styles.card} accessibilityLabel={`Needs you, ${cards.length === 1 ? 'one thing' : `1 of ${cards.length}`}`}>
        <View style={styles.iconBox}>
          <Icon name={ICON[card.kind]} size={22} strokeWidth={1.8} color={colors.ground} />
        </View>
        <View style={styles.flex}>
          <Pressable
            onPress={() => openItem(card.itemId)}
            accessibilityRole="button"
            accessibilityLabel={`${card.title}. ${card.body}. Opens the product.`}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <View style={styles.headRow}>
              <Text style={styles.kicker}>{card.kicker}</Text>
              {cards.length > 1 ? <Text style={styles.pager}>{`1 of ${cards.length}`}</Text> : null}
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

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  wrap: { gap: 10 },
  card: { flexDirection: 'row', gap: 14, borderRadius: 20, backgroundColor: colors.ink, paddingTop: 18, paddingHorizontal: 18, paddingBottom: 14 },
  iconBox: { width: 46, height: 46, borderRadius: 12, backgroundColor: 'rgba(255, 255, 255, 0.1)', alignItems: 'center', justifyContent: 'center' },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm },
  kicker: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 0.9, color: SOFT },
  pager: { fontFamily: fonts.regular, fontSize: 12, color: SOFT },
  title: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, color: colors.ground, marginTop: 4 },
  body: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: SOFT, marginTop: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 14 },
  primary: { minHeight: 38, paddingHorizontal: space.lg, borderRadius: 19, backgroundColor: colors.ground, justifyContent: 'center' },
  primaryLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  later: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  laterLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.ground },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D6D6D3' },
  dotOn: { width: 18, backgroundColor: colors.ink },
  caughtUp: { minHeight: 56, borderRadius: 16, backgroundColor: '#F6F6F4', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: space.lg },
  caughtUpText: { fontFamily: fonts.regular, fontSize: 14, color: '#333333' },
});
