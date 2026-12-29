import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { LibraryEntry } from '@/data/library';
import { PLACES, placeLabel, placesOf, twoShelves, type Choice, type Place } from '@/domain/journal';
import { colors, fonts, radius, space, stone, text } from '@/theme/tokens';
import { Icon } from './icons';
import { Bottle, Glass } from './shelf';
import { Text, TEXT_GROWS_LITTLE } from './text';
import { UsedPicture } from './used-ledge';

export type Pick = Choice<LibraryEntry>;

export const usedOf = (e: LibraryEntry) => ({
  key: e.id,
  libraryItemId: e.id,
  brand: e.brand,
  name: e.name,
  variant: e.variant,
  category: e.category,
  imageUrl: e.imageUrl,
  own: e.ownPhoto,
});

const wordsFor = (e: LibraryEntry) => [e.brand, e.name, e.variant].filter(Boolean).join(', ');
export const inPlace = (choices: readonly Pick[], place: Place | null) => (place ? choices.filter((c) => placesOf(c.entry).includes(place)) : [...choices]);

/** All, Skin, Cheeks, … : only the ones you have something for, each with how many are ticked in it. */
export function PlaceChips({ choices, ticked, value, onChange }: { choices: readonly Pick[]; ticked: ReadonlySet<string>; value: Place | null; onChange: (place: Place | null) => void }) {
  const places = PLACES.filter((p) => inPlace(choices, p).length);
  if (!places.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chips} contentContainerStyle={styles.chipsInside} accessibilityRole="tablist">
      {[null, ...places].map((p) => {
        const on = p === value;
        const n = p ? inPlace(choices, p).filter((c) => ticked.has(c.key)).length : 0;
        const label = p ? placeLabel[p] : 'All';
        return (
          <Pressable
            key={label}
            onPress={() => onChange(p)}
            accessibilityRole="tab"
            accessibilityLabel={n ? `${label}, ${n} chosen` : label}
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.chipText, on && styles.chipTextOn]}>{n ? `${label} ${n}` : label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** One product standing on a shelf: a tap ticks it, and it steps up a little. */
function Standing({ choice: c, on, onPress, width, height, picture }: { choice: Pick; on: boolean; onPress: () => void; width: number | `${number}%`; height: number; picture: { width: number; height: number } }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityLabel={wordsFor(c.entry)}
      accessibilityState={{ checked: on }}
      style={({ pressed }) => [styles.standing, { width, height }, pressed && styles.pressed]}
    >
      <View style={on && styles.up}>
        <View style={[styles.picture, { minWidth: 40, height: picture.height }]}>
          <UsedPicture product={usedOf(c.entry)} width={picture.width} height={picture.height} />
        </View>
        {on ? (
          <View style={styles.tick}>
            <Icon name="check" size={15} strokeWidth={2.8} color={colors.ground} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

type PickProps = { choices: readonly Pick[]; ticked: ReadonlySet<string>; onToggle: (key: string) => void };

/** Under the photo: everything on two shelves that slide sideways together, or one place larger on one. */
export function SlidingShelves({ choices, ticked, onToggle, large }: PickProps & { large: boolean }) {
  const shelves = large ? [choices] : twoShelves(choices.map((c) => ({ ...c, category: c.entry.category })), 4);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={large ? styles.oneShelf : styles.shelves} contentContainerStyle={styles.sliding}>
      <View style={styles.shelfStack}>
        {shelves.map((shelf) => (
          <View key={shelf[0]?.key ?? 'none'}>
            <View style={styles.row}>
              {shelf.map((c) => (
                <Standing key={c.key} choice={c} on={ticked.has(c.key)} onPress={() => onToggle(c.key)} width={large ? 92 : 78} height={large ? 146 : 104} picture={large ? { width: 84, height: 126 } : { width: 58, height: 84 }} />
              ))}
            </View>
            <Glass />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const PER_SHELF = 4;
/** Without a photo there's room for all of it: shelves of four under each other. */
export function StandingShelves({ title, choices, ticked, onToggle }: PickProps & { title: string }) {
  if (!choices.length) return null;
  const shelves = Array.from({ length: Math.ceil(choices.length / PER_SHELF) }, (_, i) => choices.slice(i * PER_SHELF, (i + 1) * PER_SHELF));
  return (
    <View>
      <Text style={styles.section} accessibilityRole="header">{title}</Text>
      {shelves.map((shelf) => (
        <View key={shelf[0]!.key} style={styles.standingShelf}>
          <View style={styles.row}>
            {shelf.map((c) => (
              <Standing key={c.key} choice={c} on={ticked.has(c.key)} onPress={() => onToggle(c.key)} width="25%" height={108} picture={{ width: 62, height: 88 }} />
            ))}
          </View>
          <Glass />
        </View>
      ))}
    </View>
  );
}

/** A product as a row with a tick, for "Same as last evening?". */
export function TickRow({ choice: c, on, onPress }: { choice: Pick; on: boolean; onPress: () => void }) {
  const e = c.entry;
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityLabel={wordsFor(e)} accessibilityState={{ checked: on }} style={({ pressed }) => [styles.tickRow, pressed && styles.pressed]}>
      <View style={styles.tile}>
        <Bottle uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} scale={0.4} photoHeight={40} />
      </View>
      <View style={styles.words}>
        <Text style={styles.brand} numberOfLines={1}>{[e.brand, e.variant].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.name} numberOfLines={2}>{e.name}</Text>
      </View>
      <View style={[styles.box, on && styles.boxOn]}>{on ? <Icon name="check" size={16} strokeWidth={2.8} color={colors.ground} /> : null}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chips: { flexGrow: 0 },
  chipsInside: { gap: space.sm, paddingHorizontal: space.xl },
  chip: { minHeight: 44, paddingHorizontal: 15, borderRadius: 22, borderWidth: 1.5, borderColor: stone[300], justifyContent: 'center' },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { ...text.strongSm, color: colors.ink },
  chipTextOn: { color: colors.ground },
  shelves: { flexGrow: 0, marginTop: space.xs },
  oneShelf: { flexGrow: 0, marginTop: 44 },
  sliding: { flexGrow: 1, paddingHorizontal: space.xl },
  shelfStack: { flexGrow: 1, gap: space.md },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  standing: { alignItems: 'center', justifyContent: 'flex-end' },
  picture: { alignItems: 'center', justifyContent: 'flex-end' },
  up: { transform: [{ translateY: -6 }] },
  tick: {
    position: 'absolute',
    right: -6,
    top: -8,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.ground,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { ...text.section, color: colors.ink, marginTop: space.xl },
  standingShelf: { marginBottom: 6 },
  tickRow: { minHeight: 64, paddingVertical: space.sm, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderColor: colors.rule },
  tile: { width: 44, height: 48, borderRadius: 10, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  words: { flex: 1, minWidth: 0 },
  brand: { ...text.small, color: colors.inkSoft },
  name: { ...text.strong, fontFamily: fonts.semibold, color: colors.ink },
  box: { width: 28, height: 28, borderRadius: radius.full, borderWidth: 1.5, borderColor: colors.fieldBorder, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  pressed: { opacity: 0.6 },
});
