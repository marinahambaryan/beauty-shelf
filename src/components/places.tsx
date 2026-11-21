import { Modal, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { LibraryEntry } from '@/data/library';
import { dateLabel } from '@/domain/library';
import { onYourList, placesSentence, stickersOf, usedUpCount, type Sticker } from '@/domain/places';
import { colors, space, stone, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { Button } from './ui';

const TILT: Record<Sticker['kind'], string> = { have: '-3deg', list: '2deg', usedUp: '-1deg', archived: '-2deg' };
/** The collection icons on the stickers (D58); archived has none. */
const STICKER_ICON: Partial<Record<Sticker['kind'], IconName>> = { have: 'have', list: 'want', usedUp: 'empties' };

/**
 * Stickers on the product's photo (D42): HAVE, ON YOUR LIST, USED UP ×2, or one grey
 * ARCHIVED sticker. Stuck slightly askew, like labels on a jar.
 */
export function Stickers({ entry, onPress }: { entry: LibraryEntry; onPress?: () => void }) {
  const stickers = stickersOf(entry);
  if (!stickers.length) return null;
  const tiles = stickers.map((s) => (
    <View key={s.kind} style={[styles.sticker, styles[s.kind], { transform: [{ rotate: TILT[s.kind] }] }]}>
      {STICKER_ICON[s.kind] ? <Icon name={STICKER_ICON[s.kind]!} size={13} strokeWidth={2.2} color={s.kind === 'have' ? colors.ground : colors.ink} /> : null}
      <Text style={[styles.stickerLabel, s.kind === 'have' && styles.onInk, s.kind === 'archived' && styles.soft]}>{s.label}</Text>
    </View>
  ));
  // On the product page the stickers open "Where is it?" (product page tidy-up).
  if (onPress && !entry.archivedAt) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${placesSentence(entry)}. Where is it?`}
        hitSlop={8}
        style={({ pressed }) => [styles.stickers, pressed && styles.pressed]}
      >
        {tiles}
      </Pressable>
    );
  }
  return (
    <View style={styles.stickers} pointerEvents="none" accessible accessibilityLabel={placesSentence(entry)}>
      {tiles}
    </View>
  );
}

/**
 * "Where is it?": Have and On your list are switches that save at once; Empties is a count,
 * since using one up is something you do (Mark used up), not a setting.
 */
export function PlacesSheet({
  entry,
  visible,
  busy,
  onClose,
  onHave,
  onList,
}: {
  entry: LibraryEntry;
  visible: boolean;
  busy: boolean;
  onClose: () => void;
  onHave: (have: boolean) => void;
  onList: (on: boolean) => void;
}) {
  const insets = useSafeAreaInsets();
  const have = entry.ownershipStatus === 'owned';
  const inWant = entry.ownershipStatus === 'wishlist';
  const times = usedUpCount(entry);
  const usedLine =
    times === 0
      ? 'Not yet'
      : `${times === 1 ? 'Once' : `${times} times`}${entry.finishedAt ? ` · last on ${dateLabel(entry.finishedAt.slice(0, 10))}` : ''}`;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]} accessibilityViewIsModal>
        <View style={styles.grip} />
        <Text style={styles.title} accessibilityRole="header">
          Where is it?
        </Text>
        <Text style={styles.sub}>It can be in more than one place.</Text>

        <Row
          icon="have"
          title="Have"
          sub={have ? 'You have one now. Turn off when you’ve used it up.' : 'Turn on when you have one.'}
          value={have}
          disabled={busy}
          onChange={onHave}
        />
        <Row
          icon="want"
          title="On your list"
          sub={inWant ? 'It’s in Want. Delete it from ⋯ if you changed your mind.' : 'Want to buy it again. It shows in Want.'}
          value={onYourList(entry)}
          disabled={busy || inWant}
          onChange={onList}
        />
        <View style={styles.row}>
          <Icon name="empties" size={22} />
          <View style={styles.flex}>
            <Text style={styles.rowTitle}>Empties</Text>
            <Text style={styles.rowSub}>{usedLine}</Text>
          </View>
        </View>

        <View style={styles.done}>
          <Button label="Done" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

function Row({
  icon,
  title,
  sub,
  value,
  disabled,
  onChange,
}: {
  icon: IconName;
  title: string;
  sub: string;
  value: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={22} />
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSub}>{sub}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={title}
        trackColor={{ false: colors.ledge, true: colors.ink }}
        thumbColor={colors.ground}
        ios_backgroundColor={colors.ledge}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  flex: { flex: 1 },
  stickers: { position: 'absolute', left: 14, bottom: 14, alignItems: 'flex-start', gap: 6 },
  sticker: { height: 24, paddingHorizontal: 9, borderRadius: 7, flexDirection: 'row', alignItems: 'center', gap: 5 },
  have: { backgroundColor: colors.ink },
  list: { backgroundColor: colors.ground, borderWidth: 1.5, borderColor: colors.ink },
  usedUp: { backgroundColor: colors.ground, borderWidth: 1.5, borderColor: colors.ink, borderStyle: 'dashed' },
  archived: { backgroundColor: colors.chip, borderWidth: 1.5, borderColor: colors.inkSoft },
  stickerLabel: { ...text.kicker, fontSize: 11, lineHeight: 14, letterSpacing: 0.9, color: colors.ink },
  onInk: { color: colors.ground },
  soft: { color: colors.inkSoft },
  scrim: { flex: 1, backgroundColor: 'rgba(17, 17, 17, 0.28)' },
  sheet: {
    backgroundColor: colors.ground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: space.xl,
    boxShadow: '0 -10px 30px rgba(0, 0, 0, 0.12)',
  },
  grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: stone[300], marginBottom: 14 },
  title: { ...text.subheading, color: colors.ink },
  sub: { ...text.bodySm, color: colors.inkSoft, marginTop: 2, marginBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, borderBottomWidth: 1, borderColor: colors.rule, paddingVertical: space.sm },
  rowTitle: { ...text.strong, color: colors.ink },
  rowSub: { ...text.caption, color: colors.inkSoft, marginTop: 2 },
  done: { marginTop: space.lg },
});
