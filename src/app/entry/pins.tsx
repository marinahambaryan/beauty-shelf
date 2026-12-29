import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PinDot, Pins, Still } from '@/components/journal-media';
import { Text, TEXT_GROWS_LITTLE } from '@/components/text';
import { Button, IconButton, LoadingState, Screen } from '@/components/ui';
import { UsedPicture } from '@/components/used-ledge';
import { useChangePin, useJournalEntry, useUsedIn } from '@/data/journal-queries';
import { useLibrary } from '@/data/queries';
import { forPins, photoBox, pinHint, pinnedLabel, placeIn, spotIn, type JournalEntry, type JournalPhoto, type Used } from '@/domain/journal';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { showToast } from '@/lib/toast';
import { useToastPlace } from '@/lib/toast-place';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { colors, fonts, radius, space, text } from '@/theme/tokens';

/** Pins on a photo (D131): tap where you used something, then say what. */
export default function PinsScreen() {
  const { id = '', photo: photoId = '' } = useLocalSearchParams<{ id: string; photo: string }>();
  const read = useJournalEntry(id);
  const library = useLibrary();
  const photo = read.data?.photos.find((p) => p.id === photoId && p.kind === 'photo');
  const found = Boolean(photo) && library.data !== undefined;
  useLeaveEmptyPage({
    reads: [read, library],
    found,
    id,
    gone: 'That photo isn’t in your Journal any more',
    what: 'This photo',
    again: { pathname: '/entry/pins', params: { id, photo: photoId } },
  });
  if (!read.data || !photo || !found) {
    return (
      <Screen bottomInset>
        <IconButton icon="back" tone="plain" onPress={() => goBack('/journal')} accessibilityLabel="Back" />
        <LoadingState label="Loading this photo" closes />
      </Screen>
    );
  }
  return <PinIt entry={read.data} photo={photo} />;
}

function PinIt({ entry, photo }: { entry: JournalEntry; photo: JournalPhoto }) {
  const insets = useSafeAreaInsets();
  const used = forPins(useUsedIn()(entry.products));
  const change = useChangePin(entry.id);
  const [width, setWidth] = useState(0);
  // Where the new pin goes, until it's said what it's for.
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  useToastPlace('bottom', insets.bottom + space.xl);

  const frame = { width, height: PHOTO + LAP };
  const box = photoBox(photo, frame);
  const pinned = photo.pins.filter((p) => used.some((u) => u.key === p.productId));
  const picked = used.find((u) => u.key === chosen && pinned.some((p) => p.productId === chosen));

  const tap = (e: GestureResponderEvent) => {
    if (!box) return;
    // A browser calls the same thing offsetX.
    const n = e.nativeEvent as typeof e.nativeEvent & { offsetX?: number; offsetY?: number };
    const at = { x: n.locationX ?? n.offsetX, y: n.locationY ?? n.offsetY };
    if (at.x === undefined || at.y === undefined) return;
    setChosen(null);
    setSpot(spotIn(box, { x: at.x, y: at.y }));
  };
  const say = (e: unknown) => showToast(toAppError(e).message);
  const put = (product: Used) => {
    if (!spot) return;
    change.mutate({ productId: product.key, to: { photoId: photo.id, ...spot } }, { onError: say });
    setSpot(null);
  };
  const takeOff = () => {
    if (picked) change.mutate({ productId: picked.key, to: null }, { onError: say });
    setChosen(null);
  };

  return (
    <View style={styles.page}>
      <View style={styles.photo} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width ? (
          <>
            <Still item={photo} frame={frame} label="Your photo" />
            <Pressable onPress={tap} accessibilityRole="button" accessibilityLabel="Your photo. Tap where you used something" style={StyleSheet.absoluteFill} />
            <Pins
              photo={photo}
              frame={frame}
              used={used}
              chosen={chosen}
              onChoose={(p) => {
                setSpot(null);
                setChosen(p);
              }}
            />
            {spot && box ? <NewPin at={placeIn(box, spot)} /> : null}
          </>
        ) : null}
      </View>
      <View style={[styles.done, { top: insets.top + space.xs }]}>
        <Pressable onPress={() => goBack('/journal')} accessibilityRole="button" style={({ pressed }) => [styles.doneButton, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.doneText}>Done</Text>
        </Pressable>
      </View>
      <ScrollView key={spot ? 'what' : (picked?.key ?? 'tap')} style={styles.panel} contentContainerStyle={[styles.panelInside, { paddingBottom: insets.bottom + space.xl }]} accessibilityLiveRegion="polite">
        {spot ? (
          <>
            <Text style={styles.title} accessibilityRole="header">
              What did you use here?
            </Text>
            <View style={styles.rows}>
              {used.map((u) => {
                const state = pinnedLabel(entry.photos, photo.id, u.key);
                return (
                  <Pressable
                    key={u.key}
                    onPress={() => put(u)}
                    accessibilityRole="button"
                    accessibilityLabel={[u.brand, u.name, u.variant, state].filter(Boolean).join(', ')}
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                  >
                    <View style={styles.tile}>
                      <UsedPicture product={u} width={30} height={40} />
                    </View>
                    <View style={styles.words}>
                      <Text style={styles.brand} numberOfLines={1}>{[u.brand, u.variant].filter(Boolean).join(' · ')}</Text>
                      <Text style={styles.name} numberOfLines={2}>{u.name}</Text>
                    </View>
                    {state ? <Text style={styles.state}>{state}</Text> : null}
                  </Pressable>
                );
              })}
            </View>
            <Button label="Cancel" variant="secondary" onPress={() => setSpot(null)} />
          </>
        ) : picked ? (
          <>
            <View style={styles.picked}>
              <View style={[styles.tile, styles.tileLarge]}>
                <UsedPicture product={picked} width={36} height={50} />
              </View>
              <Text style={[styles.title, styles.words]} accessibilityRole="header">{picked.name}</Text>
            </View>
            <View style={styles.answers}>
              <Button label="Take this pin off" variant="secondary" onPress={takeOff} />
              <Button label="Keep it" onPress={() => setChosen(null)} />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.title} accessibilityRole="header">
              Tap the photo where you used something
            </Text>
            <Text style={styles.hint}>{pinHint(pinned.length)}</Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function NewPin({ at }: { at: { x: number; y: number } }) {
  return (
    <View pointerEvents="none" style={[styles.newPin, { left: at.x - 22, top: at.y - 22 }]}>
      <PinDot large />
    </View>
  );
}

/** As much of the photo as the entry shows, so every pin put here is seen there. */
const PHOTO = 440;
/** The panel's round corners lie over it. */
const LAP = 24;
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ground },
  photo: { height: PHOTO + LAP, backgroundColor: colors.tile, overflow: 'hidden' },
  newPin: { position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255, 255, 255, 0.4)', alignItems: 'center', justifyContent: 'center' },
  done: { position: 'absolute', right: space.lg },
  doneButton: { minHeight: 44, paddingHorizontal: space.xl, borderRadius: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  doneText: { ...text.strong, color: colors.ground },
  panel: { flex: 1, marginTop: -LAP, backgroundColor: colors.ground, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  panelInside: { paddingHorizontal: space.xl, paddingTop: space.xl },
  title: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 27, letterSpacing: -0.4, color: colors.ink },
  hint: { ...text.body, color: colors.inkSoft, marginTop: 6 },
  rows: { marginTop: space.sm, marginBottom: space.lg },
  row: { minHeight: 60, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderColor: colors.rule },
  tile: { width: 44, height: 48, borderRadius: radius.md, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tileLarge: { width: 52, height: 60 },
  words: { flex: 1, minWidth: 0 },
  brand: { ...text.small, color: colors.inkSoft },
  name: { ...text.strong, color: colors.ink },
  state: { ...text.caption, color: colors.inkSoft },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  answers: { marginTop: space.xl, gap: 10 },
  pressed: { opacity: 0.6 },
});
