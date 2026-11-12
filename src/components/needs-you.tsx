import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUpdateItem } from '@/data/mutations';
import type { AttentionCard } from '@/domain/attention';
import { dismissCard } from '@/lib/dismissed-cards';
import { toAppError } from '@/lib/errors';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { openItem } from './ProductRow';
import { Notice } from './ui';

const ICON: Record<AttentionCard['kind'], IconName> = { expires: 'clock', openIt: 'jar', buyAgain: 'repeat' };

/** Saves a card's one-tap answer (mark used up, add to Want, opened today). */
function useAct(card: AttentionCard | null, onDone?: () => void) {
  const update = useUpdateItem();
  const act = () => {
    if (!card) return;
    update.mutate({ id: card.itemId, version: card.itemVersion, patch: card.action.patch }, { onSuccess: () => onDone?.() });
  };
  return { act, busy: update.isPending, error: update.isError ? toAppError(update.error).message : null };
}

/**
 * What a tag on the shelf opens: what's up, the one-tap answer, and Later (which hides
 * it on this device until its situation changes). "Open product" goes to the full page.
 */
export function NeedsSheet({ card, onClose }: { card: AttentionCard | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { act, busy, error } = useAct(card, onClose);
  return (
    <Modal visible={Boolean(card)} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        {card ? (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + space.xl }]} accessibilityViewIsModal>
            <View style={styles.grabber} />
            <Text style={styles.kicker}>{card.kicker}</Text>
            <Text style={styles.sheetTitle} accessibilityRole="header">
              {card.title}
            </Text>
            <Text style={styles.sheetBody}>{card.body}</Text>
            {error ? <Notice>{error}</Notice> : null}
            <View style={styles.sheetButtons}>
              <Pressable
                onPress={act}
                disabled={busy}
                accessibilityRole="button"
                style={({ pressed }) => [styles.bigButton, styles.bigPrimary, pressed && styles.pressed]}
              >
                {busy ? <ActivityIndicator color={colors.ground} /> : <Text style={[styles.bigLabel, styles.bigLabelPrimary]}>{card.action.label}</Text>}
              </Pressable>
              <Pressable
                onPress={() => {
                  dismissCard(card.id);
                  onClose();
                }}
                accessibilityRole="button"
                style={({ pressed }) => [styles.bigButton, styles.bigSecondary, pressed && styles.pressed]}
              >
                <Text style={styles.bigLabel}>{card.laterLabel}</Text>
              </Pressable>
            </View>
            <Pressable
              onPress={() => {
                onClose();
                openItem(card.itemId);
              }}
              accessibilityRole="link"
              style={({ pressed }) => [styles.openLink, pressed && styles.pressed]}
            >
              <Text style={styles.openLabel}>Open product</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

/** A reminder about something that isn't on the shelf (a used-up product, say): one line below it. */
export function NeedsRow({ card }: { card: AttentionCard }) {
  const { act, busy, error } = useAct(card);
  return (
    <View style={styles.rowWrap}>
      <View style={styles.row}>
        <Pressable
          onPress={() => openItem(card.itemId)}
          accessibilityRole="button"
          accessibilityLabel={`${card.title}. ${card.body}`}
          style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
        >
          <View style={styles.rowIcon}>
            <Icon name={ICON[card.kind]} size={18} strokeWidth={1.8} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.rowTitle} numberOfLines={2}>
              {card.title}
            </Text>
            <Text style={styles.rowBody} numberOfLines={1}>
              {card.body}
            </Text>
          </View>
        </Pressable>
        <Pressable onPress={act} disabled={busy} accessibilityRole="button" style={({ pressed }) => [styles.rowAction, pressed && styles.pressed]}>
          {busy ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.rowActionLabel}>{card.action.label}</Text>}
        </Pressable>
        <Pressable
          onPress={() => dismissCard(card.id)}
          accessibilityRole="button"
          accessibilityLabel={`${card.laterLabel}: ${card.title}`}
          hitSlop={6}
          style={({ pressed }) => [styles.rowClose, pressed && styles.pressed]}
        >
          <Icon name="close" size={14} strokeWidth={2.4} color={colors.inkMuted} />
        </Pressable>
      </View>
      {error ? <Notice>{error}</Notice> : null}
    </View>
  );
}

/** "2 products need you · 1 to buy again", with a dot: the line under the title. */
export function NeedsSummary({ onShelf, below }: { onShelf: number; below: readonly AttentionCard[] }) {
  const again = below.filter((c) => c.kind === 'buyAgain').length;
  const other = below.length - again;
  const parts = [
    onShelf ? `${onShelf} ${onShelf === 1 ? 'product needs' : 'products need'} you` : null,
    again ? `${again} to buy again` : null,
    other ? `${other} more below` : null,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <View style={styles.summary} accessible accessibilityRole="text">
      <View style={styles.dot} />
      <Text style={styles.summaryText}>{parts.join(' · ')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.55 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: -space.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  summaryText: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(17, 17, 17, 0.28)' },
  sheet: {
    backgroundColor: colors.ground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: space.xl,
    gap: space.xs,
    boxShadow: '0 -10px 30px rgba(0, 0, 0, 0.12)',
  },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#D6D6D3', marginBottom: space.md },
  kicker: { fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1, color: '#626262' },
  sheetTitle: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, color: colors.ink },
  sheetBody: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: '#626262' },
  sheetButtons: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  bigButton: { flex: 1, height: 48, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  bigPrimary: { backgroundColor: colors.ink },
  bigSecondary: { borderWidth: 1.5, borderColor: colors.ink },
  bigLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  bigLabelPrimary: { color: colors.ground },
  openLink: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', marginTop: space.xs },
  openLabel: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink, textDecorationLine: 'underline' },
  rowWrap: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 58, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#EDEDEB' },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  rowIcon: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, color: colors.ink },
  rowBody: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: '#626262' },
  rowAction: { height: 36, paddingHorizontal: space.md, borderRadius: 18, borderWidth: 1, borderColor: colors.ink, justifyContent: 'center' },
  rowActionLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  rowClose: { width: 28, height: 44, alignItems: 'center', justifyContent: 'center' },
});
