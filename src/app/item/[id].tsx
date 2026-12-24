import { Image } from 'expo-image';
import { imageSource } from '@/lib/image-source';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArchivedPanel, ExpiredBand } from '@/components/archive-panel';
import { Icon } from '@/components/icons';
import { ExpiryRow, LastsPicker, monthsLabel, PackPicker, packLabel, startingPackDate } from '@/components/expiry';
import { RatingInput } from '@/components/rating';
import { canRate } from '@/domain/rating';
import { FromEveryone, RatingLine, YourReview } from '@/components/reviews';
import { CreditBadge } from '@/components/photo-credit';
import { ShopStack } from '@/components/where-to-buy';
import { PhotoSoon } from '@/components/photo-soon';
import { PlacesSheet, Stickers, type TakeOut } from '@/components/places';
import { onYourList } from '@/domain/places';
import { CatalogueStatus, SendToCatalogue } from '@/components/send-to-catalogue';
import { Bottle, Polaroid } from '@/components/shelf';
import { StandChoice } from '@/components/stand-choice';
import { WhenPicker } from '@/components/when-picker';
import {
  AppText,
  Button,
  Chips,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  Notice,
  Screen,
  TextAction,
  TextField,
  TopBar,
} from '@/components/ui';
import type { LibraryEntry } from '@/data/library';
import { useDeleteItem, useUpdateItem } from '@/data/mutations';
import { useLibrary, useLibraryItem, useRatingSummary } from '@/data/queries';
import {
  archivePatch,
  categoryLabel,
  dateLabel,
  daysUntil,
  expiresOn,
  itemPatch,
  ownershipLabel,
  REPURCHASE_INTENTS,
  repurchaseLabel,
  restorePatch,
  timeLeftLabel,
  todayISO,
  type ItemDraft,
  type ItemPatch,
} from '@/domain/library';
import { finishedDateSchema, noteSchema, openedDateSchema } from '@/domain/validation';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { showToast } from '@/lib/toast';
import { colors, fonts, radius, space, stone, text } from '@/theme/tokens';

/** The editor keeps text fields as typed; they are validated on save. */
type Form = Omit<ItemDraft, 'finishedAt' | 'openedOn' | 'notes'> & { finishedAt: string; openedOn: string; notes: string };

const toForm = (e: LibraryEntry): Form => ({
  ownershipStatus: e.ownershipStatus,
  usageStatus: e.usageStatus,
  rating: e.rating,
  repurchaseIntent: e.repurchaseIntent,
  finishedAt: e.finishedAt ?? '',
  openedOn: e.openedOn ?? '',
  lastsMonths: e.lastsMonths,
  packExpiresOn: e.packExpiresOn,
  notes: e.notes ?? '',
});
const savedDraft = (e: LibraryEntry): ItemDraft => ({ ...toForm(e), finishedAt: e.finishedAt, openedOn: e.openedOn, notes: e.notes });

export default function ItemScreen() {
  const params = useLocalSearchParams<{ id: string; added?: string; existing?: string; partial?: string }>();
  const item = useLibraryItem(params.id);
  const entry = item.entry;
  // Lives here, not in the editor, so it survives the editor starting fresh after a save.
  const [notice, setNotice] = useState<string | null>(() =>
    params.added === '1' && params.partial === '1' ? 'Added. Some details didn’t save — add them below.' : null,
  );
  // Just added from the catalogue or a form: "Added to Want" with Undo, until you change something (D79).
  const [justAdded, setJustAdded] = useState(params.added === '1' && params.partial !== '1');
  const undo = useDeleteItem();
  // Outside the Editor, which starts fresh after each save, so "Where is it?" stays open (D42).
  const [placesOpen, setPlacesOpen] = useState(false);
  // The editor says whether it has unsaved changes: "Where is it?" waits for them to be saved.
  const [editorDirty, setEditorDirty] = useState(false);
  // Also outside the Editor, so a save doesn't jump back to Yours.
  const [tab, setTab] = useState<Tab>('yours');

  if (item.isPending) {
    return (
      <Screen bottomInset>
        <TopBar onBack={() => goBack()} />
        <LoadingState label="Loading product" />
      </Screen>
    );
  }
  if (item.isError) {
    return (
      <Screen bottomInset>
        <TopBar onBack={() => goBack()} />
        <ErrorState message={toAppError(item.error).message} onRetry={() => item.refetch()} />
      </Screen>
    );
  }
  if (!entry) {
    return (
      <Screen bottomInset>
        <TopBar onBack={() => goBack()} />
        <EmptyState
          title="This isn’t in your products"
          body="It may have been removed, here or on another device."
          action={<Button label="Go to my products" variant="secondary" onPress={() => router.replace('/profile')} />}
        />
      </Screen>
    );
  }
  // Keyed by version: a save (here or elsewhere) starts the editor fresh from what was stored.
  // "Where is it?" sits beside the editor, not in it: the editor starts fresh after every save,
  // and a sheet inside it went away and slid up again on each switch.
  return (
    <>
      <Editor
      key={`${entry.id}:${entry.version}`}
      entry={entry}
      onDirtyChange={setEditorDirty}
      notice={
        notice ??
        (justAdded
          ? `Added to ${ownershipLabel[entry.ownershipStatus]}${entry.source === 'personal' && entry.productId && entry.productIsPublic ? ' and the catalogue' : ''}`
          : null) ??
        (params.existing === '1' ? `Already in ${ownershipLabel[entry.ownershipStatus]}.` : null)
      }
      onUndo={justAdded && !notice ? () => undo.mutate(entry, { onSuccess: () => goBack() }) : undefined}
      undoing={undo.isPending}
      onPlacesOpen={setPlacesOpen}
      tab={tab}
      onTab={setTab}
      onSaved={() => {
        setJustAdded(false);
        setNotice('Changes saved');
      }}
      onReload={() => {
        setNotice(null);
        void item.refetch();
      }}
      />
      <ItemPlaces entry={entry} visible={placesOpen && !entry.archivedAt} dirty={editorDirty} onClose={() => setPlacesOpen(false)} />
    </>
  );
}

/** "Where is it?" for one library entry (D42, D71): Have and Want save at once. */
function ItemPlaces({ entry, visible, dirty, onClose }: { entry: LibraryEntry; visible: boolean; dirty: boolean; onClose: () => void }) {
  const placed = useUpdateItem();
  const remove = useDeleteItem();
  const place = (patch: ItemPatch) => {
    if (dirty) {
      if (process.env.EXPO_OS !== 'web') Alert.alert('Save or discard your changes first');
      return;
    }
    placed.mutate({ id: entry.id, version: entry.version, patch });
  };
  const askDelete = () => {
    // Back where you came from, with a message (D115). It waits on the save itself: this sheet
    // is gone as soon as the product leaves your list, and with it any onSuccess.
    const removeIt = () =>
      remove.mutateAsync(entry).then(
        () => {
          goBack('/profile');
          showToast(`Removed ${entry.name}`);
        },
        () => undefined,
      );
    if (process.env.EXPO_OS === 'web') {
      if (globalThis.confirm?.(`Remove ${entry.name} from your products?`)) removeIt();
      return;
    }
    Alert.alert(
      `Remove ${entry.name} from your products?`,
      entry.notes || entry.rating
        ? 'Your notes and rating go too, and it leaves your shelf. It stays in Beauty Shelf, and a review you shared stays.'
        : 'It leaves your shelf too. It stays in Beauty Shelf, and a review you shared stays.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: removeIt },
      ],
    );
  };
  // Have off (D71): used it up, or never had it? Only a used-up product goes in Empties.
  const usedUp = () =>
    place({ ownership_status: 'finished', usage_status: null, finished_at: entry.finishedAt?.slice(0, 10) === todayISO() ? entry.finishedAt : todayISO() });
  const neverHad = () => {
    if (onYourList(entry)) return place({ ownership_status: 'wishlist' });
    Alert.alert(`Where should ${entry.name} go?`, 'Move it to Want, or remove it from your products.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Move to Want', onPress: () => place({ ownership_status: 'wishlist' }) },
      { text: 'Remove it', style: 'destructive', onPress: askDelete },
    ]);
  };
  const turnHaveOff = () => {
    if (process.env.EXPO_OS === 'web') return usedUp();
    Alert.alert('Not in Have any more?', 'If you used it up, it goes in Empties.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'I used it up', onPress: usedUp },
      { text: 'I never had it', onPress: neverHad },
    ]);
  };
  // In Empties by mistake (D71): back to Have or Want, its used-up date and history line removed;
  // or never yours at all (D114): remove it, after the usual question.
  const takeOut = (to: TakeOut) => {
    if (to === 'never') return askDelete();
    place({ ownership_status: to, finished_at: null });
  };
  return (
    <PlacesSheet
      entry={entry}
      visible={visible}
      busy={placed.isPending}
      error={placed.isError ? toAppError(placed.error).message : null}
      onClose={onClose}
      onHave={(have) => (have ? place({ ownership_status: 'owned' }) : turnHaveOff())}
      onList={(on) => place({ on_list: on })}
      onTakeOut={takeOut}
    />
  );
}

type Tab = 'yours' | 'reviews';
/** The row whose editor is open under it on the Yours tab. */
type Open = 'note' | 'finished' | 'opened' | 'lasts' | 'pack' | 'again' | 'rating' | null;

function Editor({
  entry,
  onDirtyChange,
  onPlacesOpen: setPlacesOpen,
  tab,
  onTab,
  notice,
  onUndo,
  undoing = false,
  onSaved,
  onReload,
}: {
  entry: LibraryEntry;
  onDirtyChange: (dirty: boolean) => void;
  onPlacesOpen: (open: boolean) => void;
  tab: Tab;
  onTab: (tab: Tab) => void;
  notice: string | null;
  /** Takes back an add that just happened: the product leaves your products again. */
  onUndo?: () => void;
  undoing?: boolean;
  onSaved: () => void;
  onReload: () => void;
}) {
  const [form, setForm] = useState<Form>(() => toForm(entry));
  const [errors, setErrors] = useState<{ notes?: string; finishedAt?: string; openedOn?: string }>({});
  const [confirmInline, setConfirmInline] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const toggle = (row: Exclude<Open, null>) => setOpen((o) => (o === row ? null : row));
  const [menuInline, setMenuInline] = useState(false);
  const insets = useSafeAreaInsets();
  const update = useUpdateItem();
  const remove = useDeleteItem();
  const archiver = useUpdateItem();

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  // Parse what's typed; invalid text counts as a change so Save stays visible to show the error.
  const notes = noteSchema.safeParse(form.notes);
  const finished = finishedDateSchema.safeParse(form.finishedAt);
  const opened = openedDateSchema.safeParse(form.openedOn);
  const draft: ItemDraft = {
    ...form,
    notes: notes.success ? notes.data : entry.notes,
    finishedAt: finished.success ? finished.data : entry.finishedAt,
    openedOn: opened.success ? opened.data : entry.openedOn,
  };
  const patch = itemPatch(savedDraft(entry), draft);
  const dirty = Object.keys(patch).length > 0 || !notes.success || !finished.success || !opened.success;
  const bestBefore = expiresOn(draft.openedOn, draft.lastsMonths, draft.packExpiresOn);
  const left = bestBefore ? daysUntil(bestBefore) : null;

  const save = () => {
    const nextErrors = {
      notes: notes.success ? undefined : notes.error.issues[0]?.message,
      finishedAt: finished.success ? undefined : finished.error.issues[0]?.message,
      openedOn: opened.success ? undefined : opened.error.issues[0]?.message,
    };
    setErrors(nextErrors);
    if (nextErrors.notes || nextErrors.finishedAt || nextErrors.openedOn) return;
    update.mutate({ id: entry.id, version: entry.version, patch }, { onSuccess: onSaved });
  };

  const hasExperience = Boolean(entry.notes || entry.rating);
  const deleteTitle = `Remove ${entry.name} from your products?`;
  const deleteBody = hasExperience
    ? 'Your notes and rating go too, and it leaves your shelf. It stays in Beauty Shelf, and a review you shared stays.'
    : 'It leaves your shelf too. It stays in Beauty Shelf, and a review you shared stays.';
  const doDelete = () =>
    remove.mutateAsync(entry).then(
      () => {
        goBack('/profile');
        showToast(`Removed ${entry.name}`);
      },
      () => undefined,
    );
  const askDelete = () => {
    if (process.env.EXPO_OS === 'web') return setConfirmInline(true);
    Alert.alert(deleteTitle, deleteBody, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: doDelete },
    ]);
  };

  const conflict = update.isError && toAppError(update.error).kind === 'conflict';
  const note = form.notes.trim();
  const opensOn = draft.openedOn;
  // "Where is it?" lives beside the editor (ItemPlaces); it waits while there are unsaved changes.
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  // ⋯ → Archive in one tap; the reason is optional and added on the page (D37).
  const archived = Boolean(entry.archivedAt);
  const toggleArchive = () => {
    setMenuInline(false);
    if (dirty) {
      if (process.env.EXPO_OS !== 'web') Alert.alert('Save or discard your changes first');
      return;
    }
    archiver.mutate({ id: entry.id, version: entry.version, patch: archived ? restorePatch() : archivePatch() });
  };
  const openMore = () => {
    if (process.env.EXPO_OS === 'web') return setMenuInline((v) => !v);
    Alert.alert(entry.name, undefined, [
      { text: archived ? 'Bring it back' : 'Archive', onPress: toggleArchive },
      { text: 'Remove from my products', style: 'destructive', onPress: askDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const savedBest = expiresOn(entry.openedOn, entry.lastsMonths, entry.packExpiresOn);
  const savedLeft = savedBest ? daysUntil(savedBest) : null;
  const expired = !archived && entry.ownershipStatus === 'owned' && savedBest && savedLeft !== null && savedLeft < 0;
  const photoSoon = Boolean(entry.personalProductId && entry.sourceUrl && !entry.imageUrl && !entry.productId);
  const discard = () => {
    setForm(toForm(entry));
    setErrors({});
    setOpen(null);
  };
  const summary = useRatingSummary(entry.productId);
  const library = useLibrary();
  const reviewCount = summary.data?.reviews ?? 0;
  const tabs = Boolean(entry.productId);
  const onReviews = tabs && tab === 'reviews';

  return (
    <View style={styles.root}>
      <Screen
        bottomInset
        contentStyle={[styles.content, { paddingTop: 0, paddingBottom: insets.bottom + (dirty || update.isError ? 140 : space.xxxl) }]}
      >
        <View style={[styles.hero, { height: insets.top + 270 }]}>
          <View
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={[styles.heroArt, { top: insets.top + 44 }]}
          >
            {entry.imageUrl && entry.ownPhoto ? (
              // Your own photo stands as a Polaroid here too (D63).
              <Polaroid uri={entry.imageUrl} name={entry.name} height={200} />
            ) : entry.imageUrl ? (
              <Image source={imageSource(entry.imageUrl)} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
            ) : (
              <Bottle uri={null} category={entry.category} name={entry.name} sub={entry.variant} scale={2} />
            )}
          </View>
          <View style={[styles.heroButton, styles.heroLeft, { top: insets.top + 4 }]}>
            <IconButton icon="back" tone="white" size={44} iconSize={20} onPress={() => goBack()} accessibilityLabel="Back" />
          </View>
          <View style={[styles.heroButton, styles.heroRight, { top: insets.top + 4 }]}>
            <IconButton icon="more" tone="white" size={44} iconSize={20} onPress={openMore} accessibilityLabel="More" />
          </View>
          <Stickers entry={entry} onPress={() => setPlacesOpen(true)} />
          {/* Your own photo needs no credit; a catalogue photo does (D43), now as an ⓘ on the photo. */}
          <CreditBadge credit={entry.ownPhoto || entry.ownCutout ? null : entry.imageCredit} sourceUrl={entry.catalogSourceUrl} />
          {entry.productId ? (
            <ShopStack productId={entry.productId} productName={entry.name} top={insets.top + 60} />
          ) : entry.sourceUrl ? (
            <ShopStack productId={null} own={entry.sourceUrl} productName={entry.name} top={insets.top + 60} />
          ) : null}
        </View>

        <View style={styles.titleBlock}>
          {entry.brand ? <Text style={styles.brand}>{entry.brand}</Text> : null}
          <Text style={styles.name} accessibilityRole="header">
            {entry.name}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.meta}>
              {[entry.variant, categoryLabel[entry.category]]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {entry.sourceUrl ? (
              // A product from a link names its shop and opens the page (D42).
              <Pressable
                onPress={() => Linking.openURL(entry.sourceUrl!).catch(() => undefined)}
                accessibilityRole="link"
                accessibilityLabel={`From ${hostOf(entry.sourceUrl)}. Opens the shop.`}
                hitSlop={8}
                style={({ pressed }) => [styles.from, pressed && styles.pressed]}
              >
                <Text style={styles.meta}>·</Text>
                <Text style={styles.fromLabel}>{`from ${hostOf(entry.sourceUrl)}`}</Text>
                <Icon name="external" size={13} />
              </Pressable>
            ) : null}
            {entry.productId ? <RatingLine productId={entry.productId} separator /> : null}
          </View>
          {/* Added yourself: where it stands with the catalogue (D56); added straight in since D81. */}
          {entry.personalProductId && !entry.productId ? <CatalogueStatus personalProductId={entry.personalProductId} /> : null}
          {/* Added yourself: only the people who have it see it until an admin publishes it (D88). */}
          {entry.personalProductId && entry.productId ? (
            entry.productIsPublic === false ? (
              <View
                style={styles.inCatalogue}
                accessible
                accessibilityLabel="Only you. Only people who have this product can see it, until it's published."
              >
                <Icon name="lock" size={13} strokeWidth={2.4} />
                <Text style={styles.inCatalogueLabel}>Only you</Text>
              </View>
            ) : (
              <View style={styles.inCatalogue} accessible accessibilityLabel="Public. Anyone can find it.">
                <Icon name="globe" size={13} strokeWidth={2.4} />
                <Text style={styles.inCatalogueLabel}>Public</Text>
              </View>
            )
          ) : null}
          {/* Only a Polaroid or a drawing so far: look for a cleaner photo online, for your shelf only (D81). */}
          {(entry.ownPhoto || entry.ownCutout || !entry.imageUrl) && !entry.archivedAt ? (
            <TextAction
              label="Find a better photo"
              onPress={() =>
                router.push({
                  pathname: '/add/find-online',
                  params: { itemId: entry.id, brand: entry.brand, name: entry.name, category: entry.category, shade: entry.variant ?? '' },
                })
              }
            />
          ) : null}
          {/* A shop's photo, cut out (D85): stand it as a bottle, or as a Polaroid if the cut-out looks off. */}
          {entry.hasCutout && entry.cutoutUrl && entry.ownPhotoUrl && (entry.ownPhoto || entry.ownCutout) ? (
            <View style={styles.standChoice}>
              <Text style={styles.kicker}>ON YOUR SHELF</Text>
              <StandChoice
                small
                cutUri={entry.cutoutUrl}
                photoUri={entry.ownPhotoUrl}
                name={entry.name}
                category={entry.category}
                value={entry.ownCutout ? 'cut' : 'polaroid'}
                onChange={(look) => update.mutate({ id: entry.id, version: entry.version, patch: { show_polaroid: look === 'polaroid' } })}
                disabled={update.isPending}
              />
            </View>
          ) : null}
          {/* Added yourself and now in the catalogue: its photo, or your Polaroid if you'd rather (D63).
              Only when the catalogue has a photo of its own to choose instead. */}
          {entry.source === 'personal' && entry.productId && entry.imagePath && (entry.keepOwnPhoto || !(entry.ownPhoto || entry.ownCutout)) ? (
            <View style={styles.photoChoice}>
              <Text style={styles.meta}>{entry.keepOwnPhoto ? (entry.hasCutout ? 'Your photo' : 'Your Polaroid') : 'Catalogue photo'}</Text>
              <TextAction
                label={entry.keepOwnPhoto ? 'Use the catalogue photo' : entry.hasCutout ? 'Use my photo' : 'Use my Polaroid'}
                onPress={() => update.mutate({ id: entry.id, version: entry.version, patch: { keep_own_photo: !entry.keepOwnPhoto } })}
                disabled={update.isPending}
              />
            </View>
          ) : null}
        </View>

        {tabs ? (
          <View style={styles.tabs} accessibilityRole="tablist">
            {(
              [
                ['yours', 'Yours'],
                ['reviews', reviewCount ? `Reviews · ${reviewCount}` : 'Reviews'],
              ] as const
            ).map(([value, label]) => {
              const selected = tab === value;
              return (
                <Pressable
                  key={value}
                  onPress={() => onTab(value)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  style={[styles.tab, selected && styles.tabSelected]}
                >
                  <Text style={[styles.tabLabel, !selected && styles.tabLabelOff]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {photoSoon && entry.personalProductId ? <PhotoSoon entry={{ ...entry, personalProductId: entry.personalProductId }} /> : null}
        {notice && !dirty ? (
          <View style={styles.noticeRow}>
            <View style={styles.flex}>
              <Notice tone="info">{notice}</Notice>
            </View>
            {onUndo ? <TextAction label="Undo" onPress={onUndo} disabled={undoing} /> : null}
          </View>
        ) : null}
        {confirmInline ? (
          <View style={styles.confirm} accessibilityRole="alert">
            <AppText variant="label">{deleteTitle}</AppText>
            <AppText variant="body">{deleteBody}</AppText>
            <Button label="Remove" variant="danger" onPress={doDelete} loading={remove.isPending} />
            <Button label="Cancel" variant="plain" onPress={() => setConfirmInline(false)} disabled={remove.isPending} />
          </View>
        ) : null}
        {menuInline ? (
          <View style={styles.confirm}>
            <Button label={archived ? 'Bring it back' : 'Archive'} variant="secondary" onPress={toggleArchive} />
            <Button label="Remove from my products" variant="danger" onPress={() => { setMenuInline(false); askDelete(); }} />
            <Button label="Cancel" variant="plain" onPress={() => setMenuInline(false)} />
          </View>
        ) : null}
        {archiver.isError ? <Notice>{toAppError(archiver.error).message}</Notice> : null}
        {remove.isError ? <Notice>{toAppError(remove.error).message}</Notice> : null}

        {onReviews && entry.productId ? (
          <FromEveryone
            bare
            productId={entry.productId}
            productName={entry.name}
            mine={<YourReview productId={entry.productId} productName={entry.name} entryId={entry.id} privateRating={entry.rating} canRate={canRate(library.data ?? [entry], entry.productId)} />}
          />
        ) : (
          <>
            <View style={styles.section}>
              {archived ? (
                <ArchivedPanel entry={entry} />
              ) : (
                <>
                  {expired && savedBest && savedLeft !== null ? <ExpiredBand entry={entry} bestBefore={savedBest} daysLeft={savedLeft} /> : null}
                </>
              )}

              {open === 'note' || errors.notes ? (
                <TextField
                  label="Note"
                  placeholder="What you think, how you use it"
                  value={form.notes}
                  onChangeText={(v) => set('notes', v)}
                  error={errors.notes}
                  multiline
                  autoFocus
                  maxLength={5000}
                />
              ) : (
                // The note itself is tapped to edit it.
                <Pressable
                  onPress={() => setOpen('note')}
                  accessibilityRole="button"
                  accessibilityLabel={note ? `Your note: ${note}. Edit note` : 'Add a note'}
                  style={({ pressed }) => [styles.noteRow, pressed && styles.pressed]}
                >
                  {note ? (
                    <Text style={styles.note} numberOfLines={4}>
                      {note}
                    </Text>
                  ) : (
                    <Text style={styles.noteEmpty}>Add a note</Text>
                  )}
                  <Icon name="edit" size={16} color={stone[500]} />
                </Pressable>
              )}

              <View>
                {form.ownershipStatus === 'finished' ? (
                  <Detail
                    label="Used up"
                    value={finished.success && draft.finishedAt ? dateLabel(draft.finishedAt.slice(0, 10)) : form.finishedAt || 'Today'}
                    open={open === 'finished' || Boolean(errors.finishedAt)}
                    onPress={() => toggle('finished')}
                  >
                    <WhenPicker
                      question="About when did you finish it?"
                      value={/^\d{4}-\d{2}-\d{2}$/.test(form.finishedAt) ? form.finishedAt : todayISO()}
                      onChange={(iso) => set('finishedAt', iso)}
                    />
                  </Detail>
                ) : null}

                {form.ownershipStatus !== 'wishlist' ? (
                  <>
                    <Detail
                      label="Opened"
                      value={opensOn ? dateLabel(opensOn) : 'Add the date'}
                      sub={opensOn || form.ownershipStatus === 'finished' ? undefined : 'Get a reminder before it expires'}
                      open={open === 'opened' || Boolean(errors.openedOn)}
                      onPress={() => toggle('opened')}
                    >
                      <View style={styles.whenGap}>
                        <WhenPicker
                          question="About when did you open it?"
                          value={/^\d{4}-\d{2}-\d{2}$/.test(form.openedOn) ? form.openedOn : null}
                          onChange={(iso) => set('openedOn', iso)}
                        />
                        {form.openedOn ? <TextAction label="Not opened yet" onPress={() => set('openedOn', '')} /> : null}
                      </View>
                    </Detail>
                    {/* How long it lasts and the date on the pack, each opening in place (D50). */}
                    <ExpiryRow
                      label="After opening"
                      value={form.lastsMonths ? monthsLabel(form.lastsMonths) : 'Add'}
                      jar={form.lastsMonths}
                      open={open === 'lasts'}
                      onPress={() => {
                        if (!form.lastsMonths && open !== 'lasts') set('lastsMonths', 12);
                        toggle('lasts');
                      }}
                    >
                      <LastsPicker value={form.lastsMonths ?? 12} onChange={(m) => set('lastsMonths', m)} usual={null} />
                    </ExpiryRow>
                    <ExpiryRow
                      label="Date on the pack"
                      value={form.packExpiresOn ? packLabel(form.packExpiresOn) : 'Add'}
                      open={open === 'pack'}
                      onPress={() => {
                        if (!form.packExpiresOn && open !== 'pack') set('packExpiresOn', startingPackDate());
                        toggle('pack');
                      }}
                    >
                      <PackPicker value={form.packExpiresOn ?? startingPackDate()} onChange={(iso) => set('packExpiresOn', iso)} />
                    </ExpiryRow>
                    {bestBefore && left !== null ? <Detail label="Best before" value={dateLabel(bestBefore)} sub={timeLeftLabel(left)} /> : null}
                  </>
                ) : null}

                {/* Only once you've had it: a product you just want has nothing to buy again or rate yet (23 Nov). */}
                {form.ownershipStatus !== 'wishlist' ? (
                  <>
                    <Detail
                      label="Buy again?"
                      value={form.repurchaseIntent ? repurchaseLabel[form.repurchaseIntent] : 'Not set'}
                      open={open === 'again'}
                      onPress={() => toggle('again')}
                    >
                      <Chips
                        options={REPURCHASE_INTENTS.map((r) => ({ value: r, label: repurchaseLabel[r] }))}
                        value={form.repurchaseIntent}
                        onChange={(r) => set('repurchaseIntent', r)}
                        onClear={() => set('repurchaseIntent', null)}
                        accessibilityLabel="Would you buy it again?"
                      />
                    </Detail>

                    {/* Catalogue products are rated for everyone on the Reviews tab; ones added manually keep a private rating. */}
                    {!entry.productId ? (
                      <Detail
                        label="Your rating"
                        value={form.rating ? `${form.rating} of 5` : 'Not rated'}
                        open={open === 'rating'}
                        onPress={() => toggle('rating')}
                      >
                        <RatingInput value={form.rating} onChange={(r) => set('rating', r)} />
                      </Detail>
                    ) : null}
                  </>
                ) : null}
              </View>
              <Text style={styles.onlyYou}>{tabs ? 'Only you see this tab.' : 'Only you see this.'}</Text>
            </View>

            {entry.personalProductId ? <SendToCatalogue personalProductId={entry.personalProductId} quietWhilePending={photoSoon} hasPhoto={Boolean(entry.imagePath)} /> : null}
          </>
        )}
      </Screen>

      {dirty || update.isError ? (
        <View style={[styles.saveBar, { paddingBottom: insets.bottom + space.md }]}>
          {update.isError ? <Notice>{toAppError(update.error).message}</Notice> : null}
          {conflict ? (
            <Button label="Reload" variant="secondary" onPress={onReload} />
          ) : dirty ? (
            <View style={styles.saveButtons}>
              <View style={styles.flex}>
                <Button label="Discard" variant="secondary" onPress={discard} disabled={update.isPending} />
              </View>
              <View style={styles.flex}>
                <Button label="Save changes" onPress={save} loading={update.isPending} />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * One of your details as a quiet row: label, value, a chevron when it opens. Its editor
 * opens right under it instead of sitting on the page as a card (product page tidy-up).
 */
function Detail({
  label,
  value,
  sub,
  open = false,
  onPress,
  children,
}: {
  label: string;
  value: string;
  sub?: string;
  open?: boolean;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const content = (
    <>
      <Text style={styles.detailLabel}>{label}</Text>
      <View style={styles.detailRight}>
        <Text style={styles.detailValue}>{value}</Text>
        {sub ? <Text style={styles.cardSub}>{sub}</Text> : null}
      </View>
      {onPress ? (
        <View style={open ? styles.chevronOpen : undefined}>
          <Icon name="chevronRight" size={16} strokeWidth={2} color={stone[500]} />
        </View>
      ) : (
        <View style={styles.chevronSpace} />
      )}
    </>
  );
  return (
    <View style={styles.detail}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={[label, value, sub].filter(Boolean).join(', ')}
          accessibilityState={{ expanded: open }}
          style={({ pressed }) => [styles.detailRow, pressed && styles.pressed]}
        >
          {content}
        </Pressable>
      ) : (
        <View style={styles.detailRow} accessible accessibilityLabel={[label, value, sub].filter(Boolean).join(', ')}>
          {content}
        </View>
      )}
      {open && children ? <View style={styles.detailEditor}>{children}</View> : null}
    </View>
  );
}


/** "glowmart.com" from the saved link. */
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'the shop';
  }
};

const styles = StyleSheet.create({
  from: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  fromLabel: { ...text.bodySm, color: colors.ink, textDecorationLine: 'underline' },
  root: { flex: 1, backgroundColor: colors.ground },
  flex: { flex: 1 },
  content: { gap: space.xl },
  pressed: { opacity: 0.55 },
  // Photo header: edge to edge, warm grey, round white back and more buttons.
  hero: { marginHorizontal: -space.xl, backgroundColor: colors.wash, overflow: 'hidden' },
  whenGap: { gap: space.md },
  standChoice: { gap: space.sm, marginTop: space.md },
  kicker: { ...text.kicker, color: colors.inkSoft },
  photoChoice: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  inCatalogue: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    marginTop: space.sm,
    paddingHorizontal: space.md - 2,
    height: 28,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  inCatalogueLabel: { ...text.caption, color: colors.ink, fontFamily: fonts.semibold },
  heroArt: { position: 'absolute', left: 48, right: 48, bottom: 20, alignItems: 'center', justifyContent: 'center' },
  heroButton: { position: 'absolute' },
  heroLeft: { left: 12 },
  heroRight: { right: 12 },
  // Brand, then the name large, then shade · category · rating.
  titleBlock: { gap: 2, marginTop: -space.xs },
  brand: { ...text.bodySm, color: colors.inkSoft },
  name: { fontFamily: fonts.semibold, fontSize: 28, lineHeight: 33, letterSpacing: -0.6, color: colors.ink },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 2 },
  meta: { ...text.bodySm, color: colors.inkSoft },
  section: { gap: space.md },
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  // Yours | Reviews under the title; the one you're on is black with an underline.
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.rule, marginTop: -space.sm },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderColor: 'transparent', marginBottom: -1 },
  tabSelected: { borderColor: colors.ink },
  tabLabel: { ...text.strong, color: colors.ink },
  tabLabelOff: { color: colors.inkMuted },
  onlyYou: { ...text.small, color: colors.inkSoft },
  detail: { borderBottomWidth: 1, borderColor: colors.rule },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingVertical: 6 },
  detailLabel: { flex: 1, ...text.body, color: colors.ink },
  detailRight: { alignItems: 'flex-end', flexShrink: 1 },
  detailValue: { ...text.strong, color: colors.ink, textAlign: 'right' },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  chevronSpace: { width: 16 },
  detailEditor: { gap: space.md, paddingBottom: space.lg },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 44 },
  note: { flex: 1, fontFamily: fonts.hand, fontSize: 24, lineHeight: 26, color: colors.inkHand, transform: [{ rotate: '-1.5deg' }] },
  noteEmpty: { flex: 1, ...text.bodySm, color: colors.inkSoft },
  cardSub: { ...text.caption, color: colors.inkSoft },
  saveBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: space.sm,
    paddingTop: space.md,
    paddingHorizontal: space.xl,
    backgroundColor: colors.ground,
    borderTopWidth: 1,
    borderColor: colors.border,
    boxShadow: '0 -6px 20px rgba(0, 0, 0, 0.06)',
  },
  saveButtons: { flexDirection: 'row', gap: space.sm },
  confirm: { gap: space.md, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.dangerWash },
});
