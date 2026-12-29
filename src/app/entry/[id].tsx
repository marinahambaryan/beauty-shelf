import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AskSheet, type Ask } from '@/components/ask-sheet';
import { BusyOver } from '@/components/busy-over';
import { Icon } from '@/components/icons';
import { AddToJournal } from '@/components/journal-add';
import { EntryVideo, PinName, Pins, PlayMark, Still } from '@/components/journal-media';
import { MenuRow } from '@/components/menu-row';
import { openItem } from '@/components/ProductRow';
import { Sheet } from '@/components/sheet';
import { Text, TEXT_GROWS } from '@/components/text';
import { Button, IconButton, LoadingState, Screen, useRevealFocused } from '@/components/ui';
import { UsedLedge } from '@/components/used-ledge';
import { kindOf } from '@/data/journal';
import {
  useAddJournalPhotos,
  useDeleteJournalEntry,
  useJournalEntry,
  useRemoveJournalPhoto,
  useSetJournalNote,
  useUsedIn,
} from '@/data/journal-queries';
import { useLibrary } from '@/data/queries';
import { deleteBody, entryWhen, MAX_PHOTOS, mediaLabel, NOTE_MAX, noteAfterRead, productsLabel, twoShelves, type JournalEntry, type JournalPhoto, type Used } from '@/domain/journal';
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
  const shown = photos[index];
  const kind = shown?.kind ?? 'photo';

  const addPhotos = useAddJournalPhotos(entry.id);
  const takeOff = useRemoveJournalPhoto(entry.id);
  const remove = useDeleteJournalEntry(entry.id);
  const { pick, over } = usePickPhotos(photos.length);
  useToastPlace('bottom', insets.bottom + space.xl);

  const say = (e: unknown) => showToast(toAppError(e).message);
  const morePhotos = () =>
    pick((picked) =>
      addPhotos.mutate(picked, {
        onSuccess: () => {
          setAt(photos.length);
          showToast(picked.length > 1 ? `${mediaLabel(picked.map((p) => ({ kind: kindOf(p) })))} added` : picked[0]?.video ? 'Video added' : 'Photo added');
        },
        onError: say,
      }),
    );
  const takePhotoOff = () => {
    if (shown) takeOff.mutate(shown.id, { onSuccess: () => showToast(kind === 'video' ? 'Video taken off' : 'Photo taken off'), onError: say });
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
  const busy = addPhotos.isPending ? `Saving ${mediaLabel((addPhotos.variables ?? []).map((p) => ({ kind: kindOf(p) })))}` : takeOff.isPending ? `Taking the ${kind} off` : remove.isPending ? 'Deleting' : null;

  return (
    <View style={styles.page}>
      <Screen bottomInset topStrip={!photos.length} contentStyle={styles.content}>
        {photos.length ? (
          <Photos photos={photos} used={used} index={index} onIndex={setAt} />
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
              {used.length && shown?.kind === 'photo' ? (
                <Pressable
                  onPress={() => router.push({ pathname: '/entry/pins', params: { id: entry.id, photo: shown.id } })}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.pinButton, pressed && styles.pressed]}
                >
                  <Icon name="target" size={18} />
                  <Text maxFontSizeMultiplier={TEXT_GROWS} style={styles.pinButtonText}>{shown.pins.length ? 'Change pins' : 'Pin products on the photo'}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <>
              {used.map((p) => (
                <NameRow key={p.key} product={p} />
              ))}
              <View style={styles.addPhotos}>
                <Button label="Add photos or a video" variant="secondary" onPress={morePhotos} />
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
              <MenuRow icon="camera" title="Add photos or a video" sub="Your products stay" onPress={() => close(() => void setTimeout(morePhotos, 0))} />
            ) : null}
            {/* The last thing in it can't be taken off: that's Delete. */}
            {several || (photos.length && entry.products.length) ? (
              <MenuRow
                icon="minus"
                title={`Take this ${kind} off`}
                sub="Your products stay in the Journal"
                onPress={() =>
                  close(() =>
                    setAsk({
                      title: `Take this ${kind} off?`,
                      // One taken with the app's camera is nowhere else.
                      body: `It will be deleted from Beauty Shelf${shown?.pins.length ? ', with its pins' : ''}. The rest of this entry stays.`,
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
      {over}
    </View>
  );
}

/** The photos and videos, one at a time: swipe, or tap a small one. */
function Photos({ photos, used, index, onIndex }: { photos: readonly JournalPhoto[]; used: readonly Used[]; index: number; onIndex: (i: number) => void }) {
  const [width, setWidth] = useState(0);
  const pager = useRef<ScrollViewInstance>(null);
  const seen = useRef(0);
  // The pin whose product is named. Only on the photo you see.
  const [chosen, setChosen] = useState<{ photoId: string; productId: string } | null>(null);
  if (chosen && chosen.photoId !== photos[index]?.id) setChosen(null);
  // Moved from outside: a photo was added, or a small one tapped.
  useEffect(() => {
    if (!width || seen.current === index) return;
    seen.current = index;
    pager.current?.scrollTo({ x: index * width, animated: false });
  }, [index, width]);
  // A browser forgets where it was scrolled to while another page is in front (it has no width then).
  const away = useRef(false);
  const fit = (w: number) => {
    away.current = !w;
    if (!w) return;
    setWidth(w);
    pager.current?.scrollTo({ x: index * w, animated: false });
  };
  const frame = { width, height: PHOTO };
  // Only as wide as they are, so a pin beside them can still be tapped.
  const thumbsWidth = Math.min(width, photos.length * (THUMB + space.sm) - space.sm + 2 * space.xl);
  // The one you see stays in sight among many.
  const strip = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (width) strip.current?.scrollTo({ x: Math.max(0, space.xl + index * (THUMB + space.sm) + THUMB / 2 - thumbsWidth / 2), animated: true });
  }, [index, width, thumbsWidth]);
  return (
    <View style={styles.photos} onLayout={(e) => fit(e.nativeEvent.layout.width)}>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        scrollEnabled={photos.length > 1}
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) => {
          if (!width || away.current) return;
          const i = Math.min(photos.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
          if (i === seen.current) return;
          seen.current = i;
          onIndex(i);
        }}
      >
        {photos.map((p, i) => {
          const label = photos.length > 1 ? `Your ${p.kind}, ${i + 1} of ${photos.length}` : `Your ${p.kind}`;
          const named = chosen?.photoId === p.id ? used.find((u) => u.key === chosen.productId) : undefined;
          return (
            <View key={p.id} style={[styles.one, frame]}>
              {p.kind === 'video' ? (
                <EntryVideo item={p} frame={frame} active={i === index} label={label} />
              ) : (
                <>
                  <Still item={p} frame={frame} label={label} />
                  {named ? <Pressable accessible={false} onPress={() => setChosen(null)} style={StyleSheet.absoluteFill} /> : null}
                  <Pins photo={p} frame={frame} used={used} chosen={named?.key ?? null} onChoose={(productId) => setChosen(productId ? { photoId: p.id, productId } : null)} />
                  {named ? <PinName key={named.key} photo={p} frame={frame} product={named} /> : null}
                </>
              )}
            </View>
          );
        })}
      </ScrollView>
      {photos.length > 1 && width ? (
        <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} style={[styles.thumbs, { width: thumbsWidth, left: (width - thumbsWidth) / 2 }]} contentContainerStyle={styles.thumbsInside}>
          {photos.map((p, i) => (
            <Pressable
              key={p.id}
              onPress={() => onIndex(i)}
              accessibilityRole="button"
              accessibilityLabel={`Show ${p.kind} ${i + 1}`}
              accessibilityState={{ selected: i === index }}
              style={[styles.thumb, i === index && styles.thumbOn]}
            >
              {p.thumbUrl ? <Image source={imageSource(p.thumbUrl)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top center" /> : null}
              {p.kind === 'video' ? <PlayMark /> : null}
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

/** Your note, in handwriting. It saves itself when you're done writing, or leave. */
function Note({ entry }: { entry: JournalEntry }) {
  const stored = entry.note ?? '';
  const [note, setNote] = useState(stored);
  const save = useSetJournalNote(entry.id);
  const reveal = useRevealFocused();
  // It opens with the note as last read here. A newer one, written on another device, takes its
  // place when it arrives, unless you've started writing.
  const [seen, setSeen] = useState(stored);
  if (stored !== seen) {
    setSeen(stored);
    setNote(noteAfterRead(note, seen, stored));
  }
  /** On its way: leaving right after writing doesn't send it twice. */
  const sending = useRef<string | null>(null);
  const keep = () => {
    if (note.trim() === (sending.current ?? stored).trim()) return;
    const sent = note;
    sending.current = sent;
    save.mutate(sent, {
      // Still in the field: writing on, or leaving, tries again.
      onError: (e) => showToast(toAppError(e).message),
      onSettled: () => {
        if (sending.current === sent) sending.current = null;
      },
    });
  };
  const leaving = useEffectEvent(keep);
  useEffect(() => {
    // The phone may close an app in the background without a word.
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'background') leaving();
    });
    return () => {
      app.remove();
      leaving();
    };
  }, []);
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
const THUMB = 44;
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ground },
  flex: { flex: 1, minWidth: 0 },
  content: { paddingTop: 0, paddingHorizontal: 0, gap: 0 },
  top: { position: 'absolute', left: space.lg, right: space.lg, flexDirection: 'row', justifyContent: 'space-between' },
  photos: { height: PHOTO, backgroundColor: colors.tile },
  one: { overflow: 'hidden' },
  thumbs: { position: 'absolute', bottom: 14 },
  thumbsInside: { flexGrow: 1, justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xl },
  thumb: { width: THUMB, height: 56, borderRadius: 10, borderWidth: 2, borderColor: colors.ground, overflow: 'hidden', backgroundColor: colors.tile },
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
  pinButton: { minHeight: 50, marginTop: space.xs, paddingHorizontal: space.lg, borderRadius: 25, borderWidth: 1.5, borderColor: colors.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  pinButtonText: { ...text.strong, color: colors.ink },
  addPhotos: { marginTop: space.xl },
  name: { minHeight: 58, paddingVertical: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: 1, borderColor: colors.rule },
  brand: { ...text.small, color: colors.inkSoft },
  nameText: { ...text.strong, color: colors.ink },
  pressed: { opacity: 0.6 },
});
