import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import type { LibraryEntry } from '@/data/library';
import { dateLabel } from '@/domain/library';
import { onYourList, placesSentence, stickersOf, usedUpCount, type Sticker } from '@/domain/places';
import { colors, fonts, space, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { Sheet } from './sheet';
import { Button, Notice } from './ui';
import { Text } from './text';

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
 * "Where is it?": Have and Want are switches that save at once; Empties is a count with a
 * button, since using one up is something you do, not a setting.
 */
export function PlacesSheet({
  entry,
  visible,
  busy,
  error = null,
  onClose,
  onHave,
  onList,
  onUsedUp,
  onTakeOut,
}: {
  entry: LibraryEntry;
  visible: boolean;
  busy: boolean;
  /** Why the last switch didn't save. */
  error?: string | null;
  onClose: () => void;
  onHave: (have: boolean) => void;
  onList: (on: boolean) => void;
  /** The one you have is finished: it goes in Empties. "Not used up?" beside it takes that back. */
  onUsedUp: () => void;
  /**
   * Takes it out of Empties when it was put there by mistake (D71): back to Have, to Want, or
   * "I never had it", which removes it from your products after asking (D114).
   */
  onTakeOut: (to: TakeOut) => void;
}) {
  // "Not used up?" turns this sheet into the question, instead of opening another on top.
  const [asking, setAsking] = useState(false);
  const have = entry.ownershipStatus === 'owned';
  const inWant = entry.ownershipStatus === 'wishlist';
  const times = usedUpCount(entry);
  const lastOn = entry.finishedAt ? dateLabel(entry.finishedAt.slice(0, 10)) : null;
  const usedLine =
    times === 0
      ? 'Not yet'
      : times === 1
        ? `Used up ${lastOn ? `on ${lastOn}` : 'once'}`
        : `Used up ${times} times${lastOn ? `, last on ${lastOn}` : ''}`;
  return (
    <Sheet
      visible={visible}
      onClose={() => {
        setAsking(false);
        onClose();
      }}
    >
      {(close) =>
        asking ? (
          <>
            <Text style={styles.title} accessibilityRole="header">
              Take it out of Empties?
            </Text>
            <Text style={styles.sub}>Its used-up date goes too.</Text>
            <Choice icon="have" title="Back to Have" sub="You still have it." disabled={busy} onPress={() => (setAsking(false), onTakeOut('owned'))} />
            <Choice icon="want" title="Move to Want" sub="You’d like to get it." disabled={busy} onPress={() => (setAsking(false), onTakeOut('wishlist'))} />
            <Choice
              icon="minus"
              title="I never had it"
              sub="Remove it from your products."
              danger
              disabled={busy}
              onPress={() => onTakeOut('never')}
            />
            <View style={styles.done}>
              <Button label="Cancel" variant="secondary" onPress={() => setAsking(false)} />
            </View>
          </>
        ) : (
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
            sub={inWant ? 'Turn off to remove it from your products.' : 'Turn on to buy it again.'}
            value={onYourList(entry)}
            disabled={busy}
            onChange={onList}
          />
          <View style={styles.row}>
            <Icon name="empties" size={22} />
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>Empties</Text>
              <Text style={styles.rowSub}>{usedLine}</Text>
            </View>
            {entry.ownershipStatus === 'finished' ? (
              // A real button, outlined, so it doesn't read as a note (D114).
              <Pressable
                onPress={() => setAsking(true)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel="Not used up? Take it out of Empties"
                style={({ pressed }) => [styles.outlined, (pressed || busy) && styles.outlinedPressed]}
              >
                <Text style={styles.outlinedLabel}>Not used up?</Text>
              </Pressable>
            ) : have ? (
              // Turning Have off asks this too, but nothing here said so.
              <Pressable
                onPress={onUsedUp}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel="I used it up. Move it to Empties"
                style={({ pressed }) => [styles.outlined, (pressed || busy) && styles.outlinedPressed]}
              >
                <Text style={styles.outlinedLabel}>I used it up</Text>
              </Pressable>
            ) : null}
          </View>

          {error ? <Notice>{error}</Notice> : null}
          <View style={styles.done}>
            <Button label="Done" onPress={() => close()} />
          </View>
        </>
        )
      }
    </Sheet>
  );
}

export type TakeOut = 'owned' | 'wishlist' | 'never';

/** One answer to "Take it out of Empties?": a row you tap, with a line on what it means. */
function Choice({
  icon,
  title,
  sub,
  danger = false,
  disabled,
  onPress,
}: {
  icon: IconName;
  title: string;
  sub: string;
  danger?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const tone = danger ? colors.danger : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      style={({ pressed }) => [styles.row, (pressed || disabled) && styles.outlinedPressed]}
    >
      <Icon name={icon} size={22} color={tone} />
      <View style={styles.flex}>
        <Text style={[styles.rowTitle, { color: tone }]}>{title}</Text>
        <Text style={styles.rowSub}>{sub}</Text>
      </View>
      <Icon name="chevronRight" size={14} color={colors.inkMuted} />
    </Pressable>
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
        // React Native puts it at the top of its row otherwise.
        style={styles.switch}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  outlined: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1.5, borderColor: colors.ink, justifyContent: 'center' },
  outlinedPressed: { opacity: 0.55 },
  outlinedLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  pressed: { opacity: 0.6 },
  flex: { flex: 1 },
  switch: { alignSelf: 'center' },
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
