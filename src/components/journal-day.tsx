import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useUsedIn } from '@/data/journal-queries';
import { clock, mediaLabel, partOf, productsLabel, stillOf, twoShelves, type JournalEntry, type JournalPhoto } from '@/domain/journal';
import { imageSource } from '@/lib/image-source';
import { colors, fonts, space, text } from '@/theme/tokens';
import { Icon } from './icons';
import { Text, TEXT_GROWS_LITTLE } from './text';
import { UsedLedge } from './used-ledge';

export const openEntry = (id: string) => router.push({ pathname: '/entry/[id]', params: { id } });

/** What you saved on one day: one entry large, several as a list, earliest first. */
export function JournalDay({ entries }: { entries: readonly JournalEntry[] }) {
  const [only, second] = entries;
  // Keyed, so another day's photo never stands in while this one loads.
  if (only && !second) return <One key={only.id} entry={only} />;
  return (
    <View style={styles.list}>
      {entries.map((e) => (
        <Line key={e.id} entry={e} />
      ))}
    </View>
  );
}

const spoken = (e: JournalEntry, products: number) =>
  [
    `${partOf(e.time)}, ${e.time}`,
    e.photos.length ? mediaLabel(e.photos) : null,
    productsLabel(products),
    e.note,
  ]
    .filter(Boolean)
    .join(', ');

function One({ entry: e }: { entry: JournalEntry }) {
  const used = useUsedIn()(e.products);
  const photo = e.photos[0];
  return (
    <Pressable onPress={() => openEntry(e.id)} accessibilityRole="button" accessibilityLabel={spoken(e, used.length)} style={({ pressed }) => [styles.one, pressed && styles.pressed]}>
      {photo ? <Photo photo={photo} count={e.photos.length} style={styles.large} /> : null}
      <Text style={[styles.note, !e.note && styles.noNote]}>{e.note ?? 'Add a note'}</Text>
      <Text style={styles.sub}>{[e.time, used.length ? productsLabel(used.length) : null].filter(Boolean).join(', ')}</Text>
      {used.length ? (
        <View style={styles.ledge}>
          <UsedLedge products={used} height={photo ? 72 : 104} widest={photo ? 34 : 60} />
        </View>
      ) : null}
    </Pressable>
  );
}

function Line({ entry: e }: { entry: JournalEntry }) {
  const used = useUsedIn()(e.products);
  const photo = e.photos[0];
  const words = (
    <View>
      <Text style={styles.part}>{partOf(e.time)}</Text>
      <Text style={styles.sub}>{[e.time, used.length ? productsLabel(used.length) : null].filter(Boolean).join(', ')}</Text>
      {e.note ? (
        <Text style={styles.noteSmall} numberOfLines={photo ? 3 : undefined}>
          {e.note}
        </Text>
      ) : null}
    </View>
  );
  return (
    <Pressable onPress={() => openEntry(e.id)} accessibilityRole="button" accessibilityLabel={spoken(e, used.length)} style={({ pressed }) => [styles.line, photo && styles.beside, pressed && styles.pressed]}>
      {photo ? (
        <>
          <Photo photo={photo} count={e.photos.length} style={styles.small} />
          <View style={styles.right}>
            {words}
            <View style={styles.shelves}>
              {twoShelves(used, 5).map((shelf) => (
                <UsedLedge key={shelf[0]!.key} products={shelf} height={42} widest={26} />
              ))}
            </View>
          </View>
        </>
      ) : (
        <>
          {words}
          <View style={styles.ledge}>
            <UsedLedge products={used} height={84} widest={50} />
          </View>
        </>
      )}
    </Pressable>
  );
}

function Photo({ photo, count, style }: { photo: JournalPhoto; count: number; style: object }) {
  const uri = stillOf(photo);
  return (
    <View style={[styles.photo, style]}>
      {uri ? <Image source={imageSource(uri)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top center" transition={150} /> : null}
      {count > 1 ? (
        <View style={styles.badge}>
          <Icon name="photos" size={15} strokeWidth={2.2} color={colors.ground} />
          <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.badgeText}>{count}</Text>
        </View>
      ) : photo.kind === 'video' ? (
        <View style={styles.badge}>
          <Icon name="play" size={13} color={colors.ground} />
          <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.badgeText}>{clock(photo.durationMs ?? 0)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  one: { marginTop: space.xs },
  photo: { backgroundColor: colors.tile, overflow: 'hidden' },
  large: { height: 330, borderRadius: 22 },
  small: { width: 148, height: 200, borderRadius: 14 },
  badge: {
    position: 'absolute',
    right: 10,
    top: 10,
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(17, 17, 17, 0.72)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badgeText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ground },
  note: { marginTop: space.md, fontFamily: fonts.hand, fontSize: 27, lineHeight: 32, color: colors.inkHand },
  noNote: { color: colors.inkMuted },
  noteSmall: { marginTop: 6, fontFamily: fonts.hand, fontSize: 24, lineHeight: 28, color: colors.inkHand },
  sub: { ...text.caption, color: colors.inkSoft },
  ledge: { marginTop: space.md },
  list: { marginTop: -space.md },
  line: { paddingVertical: 18, borderBottomWidth: 1, borderColor: colors.rule },
  beside: { flexDirection: 'row', gap: space.lg },
  right: { flex: 1, minWidth: 0, justifyContent: 'space-between', gap: space.sm },
  shelves: { gap: space.sm },
  part: { ...text.section, color: colors.ink },
  pressed: { opacity: 0.7 },
});
