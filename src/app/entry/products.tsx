import { Image } from 'expo-image';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AskSheet, type Ask } from '@/components/ask-sheet';
import { EmptyWords, PillButton } from '@/components/empty-shelf';
import { Icon } from '@/components/icons';
import { inPlace, PlaceChips, SlidingShelves, StandingShelves, TickRow, usedOf } from '@/components/journal-pick';
import { PlayBadge, PlayMark } from '@/components/journal-media';
import { Text, TEXT_GROWS_LITTLE } from '@/components/text';
import { Button, IconButton, LoadingState, Screen } from '@/components/ui';
import { UsedPicture } from '@/components/used-ledge';
import { useAddJournalEntry, useJournalEntry, useLastLike, useSetJournalProducts } from '@/data/journal-queries';
import { useCollections, useLibrary, useRoutineIds } from '@/data/queries';
import { choicesFor, choicesOf, idsToSave, MAX_PHOTOS, productsLabel, sameLabel, sameTicks, saveLabel, sessionOf, stillOf, timeNow, type Place } from '@/domain/journal';
import { toAppError } from '@/lib/errors';
import { imageSource } from '@/lib/image-source';
import { setDraftPhotos, useDraftPhotos } from '@/lib/journal-draft';
import { goBack } from '@/lib/navigation';
import { showToast } from '@/lib/toast';
import { useToastPlace } from '@/lib/toast-place';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { usePickPhotos } from '@/lib/use-pick-photos';
import { useToday } from '@/lib/use-today';
import { colors, fonts, radius, space, text } from '@/theme/tokens';

const NONE: readonly string[] = [];

/**
 * "What did you use?" (D130): for a new entry, over its photo or on a page of its own, and for
 * changing the products of one you saved (`entryId`). `same` starts from the last one like it.
 */
export default function UsedProductsScreen() {
  const params = useLocalSearchParams<{ day?: string; entryId?: string; same?: string }>();
  const insets = useSafeAreaInsets();
  const today = useToday();
  const entryId = params.entryId ?? '';
  const editing = entryId !== '';
  const saved = useJournalEntry(entryId);
  const [now] = useState(timeNow);
  const day = saved.data?.day ?? params.day ?? today;
  const time = saved.data?.time ?? now;

  const library = useLibrary();
  const shelves = useCollections();
  const routine = useRoutineIds();
  const last = useLastLike({ day, time, id: entryId || undefined });
  const linked = useMemo(() => saved.data?.products.flatMap((p) => p.libraryItemId ?? []) ?? NONE, [saved.data]);
  const choices = useMemo(() => choicesFor(library.data ?? [], routine, day, linked), [library.data, routine, day, linked]);
  const lastKeys = useMemo(() => choicesOf(choices, last?.products.flatMap((p) => p.libraryItemId ?? []) ?? NONE), [choices, last]);

  const [step, setStep] = useState<'pick' | 'same'>(params.same ? 'same' : 'pick');
  const [place, setPlace] = useState<Place | null>(null);
  // Null until something is tapped: then what was there, or what you used last time.
  const [touched, setTouched] = useState<ReadonlySet<string> | null>(null);
  const start = useMemo(() => new Set(editing ? choicesOf(choices, linked) : params.same ? lastKeys : NONE), [editing, choices, linked, params.same, lastKeys]);
  const ticked = touched ?? start;
  const toggle = (key: string) => {
    const next = new Set(ticked);
    if (!next.delete(key)) next.add(key);
    setTouched(next);
  };

  const draft = useDraftPhotos();
  // The picked photos are gone with the page.
  useEffect(() => () => setDraftPhotos([]), []);
  const { pick, over } = usePickPhotos(draft.length);
  const [shownPhoto, setShownPhoto] = useState(0);
  const photos = editing
    ? (saved.data?.photos ?? []).map((p) => ({ uri: stillOf(p), thumb: p.thumbUrl, ms: p.kind === 'video' ? (p.durationMs ?? 0) : null }))
    : draft.map((p) => ({ uri: p.video ? p.thumbUri : p.uri, thumb: p.thumbUri, ms: p.video?.durationMs ?? null }));
  const photo = photos[Math.min(shownPhoto, photos.length - 1)];

  const add = useAddJournalEntry();
  const change = useSetJournalProducts(entryId);
  const saving = add.isPending || change.isPending;
  const ids = idsToSave(choices, ticked, linked);
  const label = saveLabel(ids.length, photos.length);
  // Leaving would lose the photos you picked and what you ticked, so it asks first. Just looking doesn't.
  const [ask, setAsk] = useState<Ask | null>(null);
  const [leaving, setLeaving] = useState(false);
  const unsaved = draft.length > 0 || !sameTicks(ticked, start);
  const allowLeaving = usePreventRemove(unsaved && !leaving && !saving, ({ repeat }) =>
    setAsk({
      title: 'Leave without saving?',
      choices: [
        {
          label: 'Leave',
          tone: 'danger',
          onPress: () => {
            setLeaving(true);
            repeat();
          },
        },
      ],
      cancel: 'Stay',
    }),
  );
  const asking = <AskSheet ask={ask} onClose={() => setAsk(null)} />;
  const save = async () => {
    if (saving) return;
    try {
      if (editing) {
        await change.mutateAsync(ids);
        setLeaving(true);
        allowLeaving();
        goBack('/journal');
        showToast('Products changed');
      } else {
        const id = await add.mutateAsync({ day, time: timeNow(), photos: draft, libraryItemIds: ids });
        setLeaving(true);
        allowLeaving();
        router.replace({ pathname: '/entry/[id]', params: { id } });
        showToast('Saved in your Journal');
      }
    } catch (e) {
      showToast(toAppError(e).message);
    }
  };

  useToastPlace('top', insets.top + 60);
  const ready = library.data !== undefined && shelves.data !== undefined && (!editing || Boolean(saved.data));
  useLeaveEmptyPage({
    reads: editing ? [library, shelves, saved] : [library, shelves],
    found: ready,
    id: entryId || undefined,
    gone: editing ? 'That isn’t in your Journal any more' : undefined,
    what: 'Your products',
    again: { pathname: '/entry/products', params },
  });

  const same = lastKeys.length ? sameLabel(sessionOf(time)) : null;
  const goSame = () => {
    setTouched(new Set([...ticked, ...lastKeys]));
    setStep('same');
  };
  const back = () => {
    if (step === 'same' && !params.same) setStep('pick');
    else goBack('/journal');
  };

  if (!ready) {
    return (
      <Screen bottomInset>
        <IconButton icon="back" tone="plain" onPress={back} accessibilityLabel="Back" />
        <LoadingState label="Loading your products" closes />
      </Screen>
    );
  }

  const nothing = (
    <EmptyWords
      title="Nothing in Have yet"
      body={photos.length ? 'You can save it now and add products later.' : 'Add what you use, then choose it here.'}
      action={<PillButton label="Find products" onPress={() => router.push('/search')} />}
    />
  );

  if (step === 'pick' && photo) {
    return (
      <View style={styles.page}>
        <View style={styles.photo}>
          {photo.uri ? <Image source={imageSource(photo.uri)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top center" accessibilityLabel={photo.ms === null ? 'Your photo' : 'Your video'} /> : null}
          {photo.ms === null ? null : (
            <View style={styles.length}>
              <PlayBadge ms={photo.ms} />
            </View>
          )}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbs} contentContainerStyle={styles.thumbsInside}>
            {photos.length > 1 || !editing
              ? photos.map((p, i) => (
                  <Pressable
                    key={p.uri ?? i}
                    onPress={() => setShownPhoto(i)}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.ms === null ? 'Photo' : 'Video'} ${i + 1} of ${photos.length}`}
                    accessibilityState={{ selected: p === photo }}
                    style={[styles.thumb, p === photo && styles.thumbOn]}
                  >
                    {p.thumb ? <Image source={imageSource(p.thumb)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top center" /> : null}
                    {p.ms === null ? null : <PlayMark />}
                  </Pressable>
                ))
              : null}
            {!editing && photos.length < MAX_PHOTOS ? (
              <Pressable
                onPress={() => pick((more) => setDraftPhotos([...draft, ...more]))}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Add more photos or a video"
                style={({ pressed }) => [styles.thumb, styles.more, pressed && styles.pressed]}
              >
                <Icon name="plus" size={20} />
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
        <View style={[styles.top, { top: insets.top + space.xs }]}>
          <IconButton icon="back" tone="white" onPress={back} disabled={saving} accessibilityLabel="Back" />
          <Pressable
            onPress={save}
            disabled={saving || !label}
            accessibilityRole="button"
            accessibilityLabel={ids.length ? `Save with ${productsLabel(ids.length)}` : (label ?? 'Save')}
            accessibilityState={{ busy: saving, disabled: saving || !label }}
            style={({ pressed }) => [styles.save, pressed && styles.pressed]}
          >
            {saving ? <ActivityIndicator color={colors.ground} /> : <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.saveText}>{label ?? 'Save'}</Text>}
          </Pressable>
        </View>
        <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
          <View style={styles.panelHead}>
            <Text style={styles.panelTitle} accessibilityRole="header">
              What did you use?
            </Text>
            {same ? (
              <Pressable onPress={goSame} accessibilityRole="button" style={({ pressed }) => [styles.same, pressed && styles.pressed]}>
                <Icon name="repeat" size={18} />
                <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.sameText}>{same}</Text>
              </Pressable>
            ) : null}
          </View>
          {choices.length ? (
            <>
              <PlaceChips choices={choices} ticked={ticked} value={place} onChange={setPlace} />
              <View style={styles.shelves}>
                {/* Another place starts from its beginning again. */}
                <SlidingShelves key={place ?? 'all'} choices={inPlace(choices, place)} ticked={ticked} onToggle={toggle} large={place !== null} />
              </View>
            </>
          ) : (
            <View style={styles.nothing}>{nothing}</View>
          )}
        </View>
        {over}
        {asking}
      </View>
    );
  }

  const shown = inPlace(choices, place);
  const lastOnes = choices.filter((c) => lastKeys.includes(c.key));
  const others = choices.filter((c) => !lastKeys.includes(c.key));
  return (
    <View style={styles.page}>
      <Screen bottomInset contentStyle={[styles.plain, { paddingBottom: insets.bottom + 110 }]}>
        <View style={styles.plainBack}>
          <IconButton icon="back" tone="plain" onPress={back} disabled={saving} accessibilityLabel="Back" />
        </View>
        {step === 'same' && lastOnes.length ? (
          <>
            <View style={styles.sameHead}>
              {photo?.thumb ? <Image source={imageSource(photo.thumb)} style={styles.samePhoto} contentFit="cover" contentPosition="top center" accessibilityLabel={photo.ms === null ? 'Your photo' : 'Your video'} /> : null}
              <View style={styles.flex}>
                <Text style={styles.sameTitle} accessibilityRole="header">{`${same}?`}</Text>
                <Text style={styles.soft}>Untick what you didn’t use.</Text>
              </View>
            </View>
            {lastOnes.map((c) => (
              <TickRow key={c.key} choice={c} on={ticked.has(c.key)} onPress={() => toggle(c.key)} />
            ))}
            {others.length ? (
              <>
                <Text style={styles.section} accessibilityRole="header">
                  Anything else?
                </Text>
                {others.map((c) => (
                  <TickRow key={c.key} choice={c} on={ticked.has(c.key)} onPress={() => toggle(c.key)} />
                ))}
              </>
            ) : null}
          </>
        ) : (
          <>
            <Text style={styles.title} accessibilityRole="header">
              What did you use?
            </Text>
            {same ? (
              <Pressable
                onPress={goSame}
                accessibilityRole="button"
                accessibilityLabel={`${same}, ${productsLabel(lastOnes.length)}`}
                style={({ pressed }) => [styles.sameCard, pressed && styles.pressed]}
              >
                <View style={styles.samePictures}>
                  {lastOnes.slice(0, 5).map((c) => (
                    <UsedPicture key={c.key} product={usedOf(c.entry)} width={20} height={36} />
                  ))}
                </View>
                <View style={styles.flex}>
                  <Text style={styles.sameCardTitle}>{same}</Text>
                  <Text style={styles.sameCardSub}>{productsLabel(lastOnes.length)}</Text>
                </View>
                <Icon name="repeat" size={20} />
              </Pressable>
            ) : null}
            {choices.length ? (
              <>
                <View style={styles.plainChips}>
                  <PlaceChips choices={choices} ticked={ticked} value={place} onChange={setPlace} />
                </View>
                <StandingShelves title="Routine" choices={shown.filter((c) => c.group === 'routine')} ticked={ticked} onToggle={toggle} />
                <StandingShelves title="Also open" choices={shown.filter((c) => c.group === 'open')} ticked={ticked} onToggle={toggle} />
                <StandingShelves title="Everything else" choices={shown.filter((c) => c.group === 'rest')} ticked={ticked} onToggle={toggle} />
              </>
            ) : (
              <View style={styles.nothingPlain}>{nothing}</View>
            )}
          </>
        )}
      </Screen>
      {choices.length ? (
        <View style={[styles.bar, { paddingBottom: insets.bottom + 14 }]}>
          <Button
            label={ids.length ? `Save · ${productsLabel(ids.length)}` : (label ?? 'Pick what you used')}
            onPress={save}
            loading={saving}
            disabled={!label}
          />
        </View>
      ) : null}
      {asking}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ground },
  flex: { flex: 1, minWidth: 0 },
  // The panel's round corners lie over it.
  photo: { flex: 1, marginBottom: -24, backgroundColor: colors.tile, justifyContent: 'flex-end' },
  length: { alignItems: 'center', marginBottom: 10 },
  thumbs: { flexGrow: 0, marginBottom: 24 + 14 },
  thumbsInside: { flexGrow: 1, justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xl },
  thumb: { width: 44, height: 56, borderRadius: 10, borderWidth: 2, borderColor: colors.ground, overflow: 'hidden', backgroundColor: colors.ground },
  thumbOn: { borderColor: colors.ink },
  more: { backgroundColor: 'rgba(255, 255, 255, 0.92)', borderWidth: 0, alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', left: space.lg, right: space.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  save: { minHeight: 44, minWidth: 88, paddingHorizontal: 18, borderRadius: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  saveText: { ...text.strong, color: colors.ground },
  panel: { backgroundColor: colors.ground, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 14 },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingLeft: space.xl, paddingRight: space.sm, marginBottom: 6 },
  panelTitle: { flexShrink: 1, fontFamily: fonts.extrabold, fontSize: 20, lineHeight: 24, letterSpacing: -0.7, color: colors.ink },
  same: { minHeight: 44, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: 6 },
  sameText: { ...text.strongSm, color: colors.ink },
  // As tall with one shelf as with two, so the photo doesn't jump.
  shelves: { minHeight: 246 },
  nothing: { minHeight: 200, paddingHorizontal: space.xl },
  nothingPlain: { marginTop: space.xl },
  plain: { gap: 0 },
  plainBack: { marginLeft: -space.md, marginTop: -space.lg },
  title: { fontFamily: fonts.extrabold, fontSize: 26, lineHeight: 30, letterSpacing: -0.7, color: colors.ink, marginTop: 6 },
  sameCard: { marginTop: 14, minHeight: 64, paddingVertical: 10, paddingHorizontal: 14, borderRadius: radius.lg, backgroundColor: colors.tile, flexDirection: 'row', alignItems: 'center', gap: space.md },
  samePictures: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  sameCardTitle: { ...text.strong, color: colors.ink },
  sameCardSub: { ...text.caption, color: colors.inkSoft },
  plainChips: { marginTop: space.lg, marginHorizontal: -space.xl },
  sameHead: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 6, marginBottom: 10 },
  samePhoto: { width: 66, height: 84, borderRadius: 12, backgroundColor: colors.tile },
  sameTitle: { fontFamily: fonts.extrabold, fontSize: 24, lineHeight: 28, letterSpacing: -0.7, color: colors.ink },
  soft: { ...text.bodySm, color: colors.inkSoft, marginTop: 4 },
  section: { ...text.section, color: colors.ink, marginTop: 24, marginBottom: 4 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 14, paddingHorizontal: space.xl, backgroundColor: colors.ground, borderTopWidth: 1, borderColor: colors.rule },
  pressed: { opacity: 0.6 },
});
