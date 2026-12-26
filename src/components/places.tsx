import { StyleSheet, View } from 'react-native';

import type { LibraryEntry } from '@/data/library';
import { placesSentence, stickersOf, type Sticker } from '@/domain/places';
import { colors, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { Text } from './text';

const TILT: Record<Sticker['kind'], string> = { have: '-3deg', list: '2deg', usedUp: '-1deg', archived: '-2deg' };
/** The collection icons on the stickers (D58); archived has none. */
const STICKER_ICON: Partial<Record<Sticker['kind'], IconName>> = { have: 'have', list: 'want', usedUp: 'empties' };

/** Stickers on the product's photo (D42), stuck slightly askew, like labels on a jar. Only ARCHIVED shows there now (D127). */
export function Stickers({ entry }: { entry: LibraryEntry }) {
  const stickers = stickersOf(entry);
  if (!stickers.length) return null;
  return (
    <View style={styles.stickers} pointerEvents="none" accessible accessibilityLabel={placesSentence(entry)}>
      {stickers.map((s) => (
        <View key={s.kind} style={[styles.sticker, styles[s.kind], { transform: [{ rotate: TILT[s.kind] }] }]}>
          {STICKER_ICON[s.kind] ? <Icon name={STICKER_ICON[s.kind]!} size={13} strokeWidth={2.2} color={s.kind === 'have' ? colors.ground : colors.ink} /> : null}
          <Text style={[styles.stickerLabel, s.kind === 'have' && styles.onInk, s.kind === 'archived' && styles.soft]}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stickers: { position: 'absolute', left: 14, bottom: 14, alignItems: 'flex-start', gap: 6 },
  sticker: { height: 24, paddingHorizontal: 9, borderRadius: 7, flexDirection: 'row', alignItems: 'center', gap: 5 },
  have: { backgroundColor: colors.ink },
  list: { backgroundColor: colors.ground, borderWidth: 1.5, borderColor: colors.ink },
  usedUp: { backgroundColor: colors.ground, borderWidth: 1.5, borderColor: colors.ink, borderStyle: 'dashed' },
  archived: { backgroundColor: colors.chip, borderWidth: 1.5, borderColor: colors.inkSoft },
  stickerLabel: { ...text.kicker, fontSize: 11, lineHeight: 14, letterSpacing: 0.9, color: colors.ink },
  onInk: { color: colors.ground },
  soft: { color: colors.inkSoft },
});
