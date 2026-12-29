import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useJournalOf } from '@/data/journal-queries';
import type { LibraryEntry } from '@/data/library';
import { dayLabel, usedOnLabel } from '@/domain/journal';
import { imageSource } from '@/lib/image-source';
import { useToday } from '@/lib/use-today';
import { colors, space, text } from '@/theme/tokens';
import { Icon } from './icons';
import { openEntry } from './journal-day';
import { PlayMark } from './journal-media';
import { Text } from './text';

/** The newest photos; older ones are in the Journal. */
const MOST = 12;

/** On a product's page (D130): the days you used it, and your photos from them. Nothing until there's one. */
export function InYourJournal({ entry }: { entry: LibraryEntry }) {
  const today = useToday();
  const { data } = useJournalOf(entry);
  const latest = data?.[0];
  const label = usedOnLabel((data ?? []).map((e) => e.day), today);
  if (!latest || !label) return null;
  const photos = data.flatMap((e) => (e.photos[0] ? [{ entry: e, photo: e.photos[0] }] : [])).slice(0, MOST);
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => openEntry(latest.id)}
        accessibilityRole="button"
        accessibilityLabel={`In your Journal, ${label}. Opens the latest`}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <View style={styles.words}>
          <Text style={styles.title}>In your Journal</Text>
          <Text style={styles.sub}>{label}</Text>
        </View>
        <Icon name="chevronRight" size={18} strokeWidth={2} />
      </Pressable>
      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.photos}>
          {photos.map(({ entry: e, photo }) => (
            <Pressable key={e.id} onPress={() => openEntry(e.id)} accessibilityRole="button" accessibilityLabel={`Your ${photo.kind}, ${dayLabel(e.day, today)}`} style={({ pressed }) => pressed && styles.pressed}>
              <View style={styles.photo}>
                {photo.thumbUrl ? <Image source={imageSource(photo.thumbUrl)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top center" transition={100} /> : null}
                {photo.kind === 'video' ? <PlayMark /> : null}
              </View>
              <Text style={styles.day}>{dayLabel(e.day, today)}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  head: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.md },
  words: { flex: 1, minWidth: 0 },
  title: { ...text.strong, color: colors.ink },
  sub: { ...text.caption, color: colors.inkSoft },
  scroll: { marginHorizontal: -space.xl, flexGrow: 0 },
  photos: { gap: 10, paddingHorizontal: space.xl },
  photo: { width: 90, height: 120, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.tile },
  day: { ...text.small, color: colors.inkSoft, marginTop: 4 },
  pressed: { opacity: 0.6 },
});
