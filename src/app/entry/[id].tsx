import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AskSheet, type Ask } from '@/components/ask-sheet';
import { BusyOver } from '@/components/busy-over';
import { Icon } from '@/components/icons';
import { AddToJournal } from '@/components/journal-add';
import { MenuRow } from '@/components/menu-row';
import { openItem } from '@/components/ProductRow';
import { Sheet } from '@/components/sheet';
import { Text, TEXT_GROWS } from '@/components/text';
import { Button, IconButton, LoadingState, Screen, useRevealFocused } from '@/components/ui';
import { UsedLedge } from '@/components/used-ledge';
import {
  useAddJournalPhotos,
  useDeleteJournalEntry,
  useJournalEntry,
  useRemoveJournalPhoto,
  useSetJournalNote,
  useUsedIn,
} from '@/data/journal-queries';
import { useLibrary } from '@/data/queries';
import { deleteBody, entryWhen, MAX_PHOTOS, NOTE_MAX, productsLabel, twoShelves, type JournalEntry, type JournalPhoto, type Used } from '@/domain/journal';
import { toAppError } from '@/lib/errors';
import { imageSource } from '@/lib/image-source';
import { goBack } from '@/lib/navigation';
import { showToast } from '@/lib/toast';
import { useToastPlace } from '@/lib/toast-place';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { usePickPhotos } from '@/lib/use-pick-photos';
import { useToday } from '@/lib/use-today';
import { colors, fonts, space, text, touchTarget } from '@/theme/tokens';

/** One entry of the Journal (D130): its photos, your note, and what you used. */
export default function EntryScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const read = useJournalEntry(id);
  const library = useLibrary();
  useLeaveEmptyPage({
    reads: [read, library],
    found: Boolean(read.data) && library.data !== undefined,
    id,
    gone: 'That isn’t in your Journal any more',
    what: 'This day',
    again: { pathname: '/entry/[id]', params: { id } },
    refresh: [['journal', 'month']],
  });
  if (!read.data || !library.data) {
    return (
      <Screen bottomInset>
        <IconButton icon="back" tone="plain" onPress={() => goBack('/journal')} accessibilityLabel="Back" />
        <LoadingState label="Loading this day" closes />
      </Screen>
    );
  }
  return <Entry key={id} entry={read.data} />;
}

function Entry({ entry }: { entry: JournalEntry }) {
  const insets = useSafeAreaInsets();
  const today = useToday();
  const used = useUsedIn()(entry.products);
  const [at, setAt] = useState(0);
  const [menu, setMenu] = useState(false);
  const [adding, setAdding] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const { photos } = entry;
  const index = Math.min(at, Math.max(photos.length - 1, 0));
  const several = photos.length > 1;

  const addPhotos = useAddJournalPhotos(entry.id);
  const takeOff = useRemoveJournalPhoto(entry.id);
  const remove = useDeleteJournalEntry(entry.id);
  const { pick, preparing } = usePickPhotos(photos.length);
  useToastPlace('bottom', insets.bottom + space.xl);

  const say = (e: unknown) => showToast(toAppError(e).message);
  const morePhotos = () =>
    pick((picked) =>
      addPhotos.mutate(picked, {
        onSuccess: () => {
          setAt(photos.length);
          showToast(picked.length === 1 ? 'Photo added' : 'Photos added');
        },
        onError: say,
      }),
    );
  const takePhotoOff = () => {
    const photo = photos[index];
    if (photo) takeOff.mutate(photo.id, { onSuccess: () => showToast('Photo taken off'), onError: say });
  };
  const deleteIt = () =>
    remove.mutate(undefined, {
      onSuccess: () => {
        goBack('/journal');
        showToast('Deleted from your Journal');
      },
      onError: say,
    });
  const change = () => router.push({ pathname: '/entry/products', params: { entryId: entry.id } });
  const busy = preparing ? 'Getting your photos ready' : addPhotos.isPending ? 'Saving your photos' : takeOff.isPending ? 'Taking the photo off' : remove.isPending ? 'Deleting' : null;

  return (
    <View style={styles.page}>
      <Screen bottomInset topStrip={!photos.length} contentStyle={styles.content}>
        {photos.length ? (
          <Photos photos={photos} index={index} onIndex={setAt} />
        ) : (
          <View style={[styles.wash, { paddingTop: insets.top + 64 }]}>
            {twoShelves(used, 6).map((shelf) => (
              <UsedLedge key={shelf[0]!.key} products={shelf} height={130} widest={84} opens />
            ))}
          </View>
        )}
        <View style={styles.body}>
          <Note key={entry.id} entry={entry} />
          <View style={styles.when}>
            <Text style={styles.soft}>{`${entryWhen(entry, today)} ·`}</Text>
            <View style={styles.private}>
              <Icon name="lock" size={14} color={colors.inkSoft} />
              <Text style={styles.soft}>Only you can see this</Text>
            </View>
          </View>
          <View style={styles.count}>
            <Text style={styles.countText} accessibilityRole="header">{productsLabel(used.length)}</Text>
            <Pressable onPress={change} accessibilityRole="button" accessibilityLabel={used.length ? 'Change products' : 'Choose products'} style={({ pressed }) => [styles.change, pressed && styles.pressed]}>
              <Text style={styles.changeText}>{used.length ? 'Change' : 'Choose'}</Text>
            </Pressable>
          </View>
          {photos.length ? (
            <View style={styles.shelves}>
              {twoShelves(used, 9).map((shelf) => (
                <UsedLedge key={shelf[0]!.key} products={shelf} height={shelf.length > 6 ? 72 : 96} widest={60} opens />
              ))}
            </View>
          ) : (
            <>
              {used.map((p) => (
                <NameRow key={p.key} product={p} />
              ))}
              <View style={styles.addPhotos}>
                <Button label="Add photos" variant="secondary" onPress={morePhotos} />
              </View>
            </>
          )}
        </View>
      </Screen>
      <View style={[styles.top, { top: insets.top + space.xs }]} pointerEvents="box-none">
        <IconButton icon="back" tone="white" onPress={() => goBack('/journal')} accessibilityLabel="Back" />
        <IconButton icon="more" tone="white" onPress={() => setMenu(true)} accessibilityLabel="More" />
      </View>

      <Sheet visible={menu} onClose={() => setMenu(false)}>
        {(close) => (
          <>
            {photos.length < MAX_PHOTOS ? (
              <MenuRow icon="camera" title="Add photos" sub="Your products stay" onPress={() => close(() => void setTimeout(morePhotos, 0))} />
            ) : null}
            {/* The last thing in it can't be taken off: that's Delete. */}
            {several || (photos.length && entry.products.length) ? (
              <MenuRow
                icon="minus"
                title="Take this photo off"
                sub="Your products stay in the Journal"
                onPress={() =>
                  close(() =>
                    setAsk({
                      title: 'Take this photo off?',
                      // One taken with the app's camera is nowhere else.
                      body: 'It will be deleted from Beauty Shelf. The rest of this entry stays.',
                      choices: [{ label: 'Take it off', tone: 'danger', onPress: takePhotoOff }],
                    }),
                  )
                }
              />
            ) : null}
            <MenuRow icon="plus" title="Add another for this day" sub="A new entry, with its own products" onPress={() => close(() => setAdding(true))} />
            <MenuRow
              icon="trash"
              title="Delete"
              sub="Everything in this entry"
              danger
              last
              onPress={() =>
                close(() =>
                  setAsk({
                    title: 'Delete this from your Journal?',
                    body: deleteBody(entry),
                    choices: [{ label: 'Delete', tone: 'danger', onPress: deleteIt }],
                  }),
                )
              }
            />
          </>
        )}
      </Sheet>
      <AskSheet ask={ask} onClose={() => setAsk(null)} />
      <AddToJournal day={entry.day} visible={adding} onClose={() => setAdding(false)} />
      {busy ? <BusyOver label={busy} /> : null}
    </View>
  );
}

/** The photos, one at a time: swipe, or tap a small one. */
function Photos({ photos, index, onIndex }: { photos: readonly JournalPhoto[]; index: number; onIndex: (i: number) => void }) {
  const [width, setWidth] = useState(0);
  const pager = useRef<ScrollViewInstance>(null);
  const seen = useRef(0);
  // Moved from outside: a photo was added, or a small one tapped.
  useEffect(() => {
    if (!width || seen.current === index) return;
    seen.current = index;
    pager.current?.scrollTo({ x: index * width, animated: false });
  }, [index, width]);
  return (
    <View style={styles.photos} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        scrollEnabled={photos.length > 1}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          if (!width) return;
          const i = Math.min(photos.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
          if (i === seen.current) return;
          seen.current = i;
          onIndex(i);
        }}
      >
        {photos.map((p, i) => (
          <View key={p.id} style={{ width, height: PHOTO }} accessible accessibilityRole="image" accessibilityLabel={photos.length > 1 ? `Your photo, ${i + 1} of ${photos.length}` : 'Your photo'}>
            {p.url ? <Image source={imageSource(p.url)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top center" transition={150} /> : null}
          </View>
        ))}
      </ScrollView>
      {photos.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbs} contentContainerStyle={styles.thumbsInside}>
          {photos.map((p, i) => (
            <Pressable
              key={p.id}
              onPress={() => onIndex(i)}
              accessibilityRole="button"
              accessibilityLabel={`Show photo ${i + 1}`}
              accessibilityState={{ selected: i === index }}
              style={[styles.thumb, i === index && styles.thumbOn]}
            >
              {p.thumbUrl ? <Image source={imageSource(p.thumbUrl)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top center" /> : null}
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

/** Your note, in handwriting. It saves itself when you're done writing, or leave. */
function Note({ entry }: { entry: JournalEntry }) {
  const [note, setNote] = useState(entry.note ?? '');
  const save = useSetJournalNote(entry.id);
  const reveal = useRevealFocused();
  const kept = useRef(entry.note ?? '');
  const keep = () => {
    if (note.trim() === kept.current.trim()) return;
    const before = kept.current;
    kept.current = note;
    save.mutate(note, {
      onError: (e) => {
        // Still in the field: writing on, or leaving, tries again.
        kept.current = before;
        showToast(toAppError(e).message);
      },
    });
  };
  const leaving = useEffectEvent(keep);
  useEffect(() => () => leaving(), []);
  return (
    <TextInput
      value={note}
      onChangeText={setNote}
      onFocus={() => reveal?.()}
      onBlur={keep}
      multiline
      submitBehavior="blurAndSubmit"
      returnKeyType="done"
      maxLength={NOTE_MAX}
      placeholder="Add a note"
      placeholderTextColor={colors.inkMuted}
      selectionColor={colors.ink}
      accessibilityLabel="Your note"
      maxFontSizeMultiplier={TEXT_GROWS}
      style={[styles.note, webNoOutline]}
    />
  );
}
// Browsers draw a focus ring; the cursor is enough here.
const webNoOutline = process.env.EXPO_OS === 'web' ? ({ outlineStyle: 'none', fieldSizing: 'content' } as unknown as ViewStyle) : null;

function NameRow({ product: p }: { product: Used }) {
  const id = p.libraryItemId;
  return (
    <Pressable
      disabled={!id}
      onPress={() => id && openItem(id)}
      accessibilityRole={id ? 'button' : 'text'}
      accessibilityLabel={[p.brand, p.name, p.variant].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.name, pressed && styles.pressed]}
    >
      <View style={styles.flex}>
        <Text style={styles.brand} numberOfLines={1}>{[p.brand, p.variant].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.nameText} numberOfLines={2}>{p.name}</Text>
      </View>
      {id ? <Icon name="chevronRight" size={16} strokeWidth={2} color={colors.inkMuted} /> : null}
    </Pressable>
  );
}

const PHOTO = 440;
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ground },
  flex: { flex: 1, minWidth: 0 },
  content: { paddingTop: 0, paddingHorizontal: 0, gap: 0 },
  top: { position: 'absolute', left: space.lg, right: space.lg, flexDirection: 'row', justifyContent: 'space-between' },
  photos: { height: PHOTO, backgroundColor: colors.tile },
  thumbs: { position: 'absolute', left: 0, right: 0, bottom: 14 },
  thumbsInside: { flexGrow: 1, justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xl },
  thumb: { width: 44, height: 56, borderRadius: 10, borderWidth: 2, borderColor: colors.ground, overflow: 'hidden', backgroundColor: colors.tile },
  thumbOn: { borderColor: colors.ink },
  wash: { backgroundColor: colors.wash, paddingHorizontal: space.xl, paddingBottom: space.xl, gap: space.lg },
  body: { paddingHorizontal: space.xl, paddingTop: space.lg },
  note: { fontFamily: fonts.hand, fontSize: 28, lineHeight: 34, minHeight: touchTarget, color: colors.inkHand, padding: 0, paddingVertical: space.xs, textAlignVertical: 'top' },
  when: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  private: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  soft: { ...text.bodySm, color: colors.inkSoft },
  count: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  countText: { ...text.section, color: colors.ink },
  change: { minHeight: touchTarget, justifyContent: 'center' },
  changeText: { ...text.strongSm, color: colors.ink, textDecorationLine: 'underline' },
  shelves: { gap: space.lg, marginTop: space.xs },
  addPhotos: { marginTop: space.xl },
  name: { minHeight: 58, paddingVertical: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: 1, borderColor: colors.rule },
  brand: { ...text.small, color: colors.inkSoft },
  nameText: { ...text.strong, color: colors.ink },
  pressed: { opacity: 0.6 },
});
