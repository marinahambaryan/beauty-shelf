import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import type { LibraryEntry } from '@/data/library';
import { dateLabel } from '@/domain/library';
import { onYourList, placesSentence, stickersOf, usedUpCount, type Sticker } from '@/domain/places';
import { colors, space, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { Sheet } from './sheet';
import { Button, Notice, TextAction } from './ui';

const TILT: Record<Sticker['kind'], string> = { have: '-3deg', list: '2deg', usedUp: '-1deg', archived: '-2deg' };
/** The collection icons on the stickers (D58); archived has none. */
const STICKER_ICON: Partial<Record<Sticker['kind'], IconName>> = { have: 'have', list: 'want', usedUp: 'empties' };

/**
 * Stickers on the product's photo (D42): HAVE, WANT, USED UP ×2, or one grey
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
 * "Where is it?": Have and Want are switches that save at once; Empties is a count,
 * since using one up is something you do (Mark used up), not a setting.
 */
export function PlacesSheet({
  entry,
  visible,
  busy,
  error = null,
  onClose,
  onHave,
  onList,
  onNotUsedUp,
}: {
  entry: LibraryEntry;
  visible: boolean;
  busy: boolean;
  /** Why the last switch didn't save. */
  error?: string | null;
  onClose: () => void;
  onHave: (have: boolean) => void;
  onList: (on: boolean) => void;
  /** Takes it out of Empties when it was put there by mistake (D71). */
  onNotUsedUp: () => void;
}) {
  const have = entry.ownershipStatus === 'owned';
  const inWant = entry.ownershipStatus === 'wishlist';
  const times = usedUpCount(entry);
  const usedLine =
    times === 0
      ? 'Not yet'
      : `${times === 1 ? 'Once' : `${times} times`}${entry.finishedAt ? ` · last on ${dateLabel(entry.finishedAt.slice(0, 10))}` : ''}`;
  return (
    <Sheet visible={visible} onClose={onClose}>
      {(close) => (
        <>
          <Text style={styles.title} accessibilityRole="header">
            Where is it?
          </Text>
          <Text style={styles.sub}>It can be in more than one place.</Text>

          <Row
            icon="have"
            title="Have"
            sub={have ? 'You have one now.' : 'Turn on when you have one.'}
            value={have}
            disabled={busy}
            onChange={onHave}
          />
          <Row
            icon="want"
            title="Want"
            sub={inWant ? 'Delete it from ⋯ if you changed your mind.' : 'Turn on to buy it again.'}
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
            {entry.ownershipStatus === 'finished' ? <TextAction label="Not used up?" onPress={onNotUsedUp} disabled={busy} /> : null}
          </View>

          {error ? <Notice>{error}</Notice> : null}
          <View style={styles.done}>
            <Button label="Done" onPress={() => close()} />
          </View>
        </>
      )}
    </Sheet>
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
  title: { ...text.subheading, color: colors.ink },
  sub: { ...text.bodySm, color: colors.inkSoft, marginTop: 2, marginBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, borderBottomWidth: 1, borderColor: colors.rule, paddingVertical: space.sm },
  rowTitle: { ...text.strong, color: colors.ink },
  rowSub: { ...text.caption, color: colors.inkSoft, marginTop: 2 },
  done: { marginTop: space.lg },
});
