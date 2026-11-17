import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArchivedPanel, ExpiredBand } from '@/components/archive-panel';
import { Icon } from '@/components/icons';
import { RatingInput } from '@/components/rating';
import { FromEveryone, RatingLine, YourReview } from '@/components/reviews';
import { PhotoCredit } from '@/components/photo-credit';
import { ShopStack } from '@/components/where-to-buy';
import { PhotoSoon } from '@/components/photo-soon';
import { PlacesSheet, Stickers } from '@/components/places';
import { SendToCatalogue } from '@/components/send-to-catalogue';
import { Bottle } from '@/components/shelf';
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
import { useLibraryItem } from '@/data/queries';
import {
  archivePatch,
  categoryLabel,
  dateLabel,
  daysUntil,
  expiresOn,
  itemPatch,
  LASTS_MONTHS,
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
  notes: e.notes ?? '',
});
const savedDraft = (e: LibraryEntry): ItemDraft => ({ ...toForm(e), finishedAt: e.finishedAt, openedOn: e.openedOn, notes: e.notes });

export default function ItemScreen() {
  const params = useLocalSearchParams<{ id: string; added?: string; existing?: string }>();
  const item = useLibraryItem(params.id);
  const entry = item.entry;
  // Lives here, not in the editor, so it survives the editor starting fresh after a save.
  const [notice, setNotice] = useState<string | null>(() =>
    params.added === '1' ? 'Added to library' : null,
  );
  // Outside the Editor, which starts fresh after each save, so "Where is it?" stays open (D42).
  const [placesOpen, setPlacesOpen] = useState(false);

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
        <EmptyState title="This isn’t in your library" body="It may have been deleted on another device." />
      </Screen>
    );
  }
  // Keyed by version: a save (here or elsewhere) starts the editor fresh from what was stored.
  return (
    <Editor
      key={`${entry.id}:${entry.version}`}
      entry={entry}
      notice={notice ?? (params.existing === '1' ? `Already in your library as ${ownershipLabel[entry.ownershipStatus]}.` : null)}
      placesOpen={placesOpen}
      onPlacesOpen={setPlacesOpen}
      onSaved={() => setNotice('Changes saved')}
      onReload={() => {
        setNotice(null);
        void item.refetch();
      }}
    />
  );
}

function Editor({
  entry,
  placesOpen,
  onPlacesOpen: setPlacesOpen,
  notice,
  onSaved,
  onReload,
}: {
  entry: LibraryEntry;
  placesOpen: boolean;
  onPlacesOpen: (open: boolean) => void;
  notice: string | null;
  onSaved: () => void;
  onReload: () => void;
}) {
  const [form, setForm] = useState<Form>(() => toForm(entry));
  const [errors, setErrors] = useState<{ notes?: string; finishedAt?: string; openedOn?: string }>({});
  const [confirmInline, setConfirmInline] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const [editingOpened, setEditingOpened] = useState(false);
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
  const bestBefore = expiresOn(draft.openedOn, draft.lastsMonths);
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
  const deleteTitle = `Delete ${entry.name}?`;
  const deleteBody = hasExperience
    ? 'Your notes and rating will be deleted too, and it leaves your shelf. A review you shared stays.'
    : 'It will also leave your shelf. A review you shared stays.';
  const doDelete = () => remove.mutate(entry, { onSuccess: () => goBack() });
  const askDelete = () => {
    if (process.env.EXPO_OS === 'web') return setConfirmInline(true);
    Alert.alert(deleteTitle, deleteBody, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: doDelete },
    ]);
  };

  const conflict = update.isError && toAppError(update.error).kind === 'conflict';
  const note = form.notes.trim();
  const opensOn = draft.openedOn;
  // How much of its life after opening has passed, for the bar in the Opened card.
  const used =
    bestBefore && opensOn && left !== null
      ? (() => {
          const total = daysUntil(bestBefore, new Date(`${opensOn}T12:00:00`));
          return total > 0 ? Math.min(1, Math.max(0, (total - left) / total)) : 1;
        })()
      : 0;
  // "Where is it?" (D42): Have and On your list save straight away, like archiving.
  const placed = useUpdateItem();
  const place = (patch: ItemPatch) => {
    if (dirty) {
      if (process.env.EXPO_OS !== 'web') Alert.alert('Save or discard your changes first');
      return;
    }
    placed.mutate({ id: entry.id, version: entry.version, patch });
  };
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
      { text: 'Delete from library', style: 'destructive', onPress: askDelete },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const savedBest = expiresOn(entry.openedOn, entry.lastsMonths);
  const savedLeft = savedBest ? daysUntil(savedBest) : null;
  const expired = !archived && entry.ownershipStatus === 'owned' && savedBest && savedLeft !== null && savedLeft < 0;
  const photoSoon = Boolean(entry.personalProductId && entry.sourceUrl && !entry.imageUrl && !entry.productId);
  const discard = () => {
    setForm(toForm(entry));
    setErrors({});
    setEditingNote(false);
    setEditingOpened(false);
  };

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
            {entry.imageUrl ? (
              <Image source={{ uri: entry.imageUrl }} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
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
          <Stickers entry={entry} />
          {entry.productId ? <ShopStack productId={entry.productId} productName={entry.name} top={insets.top + 60} /> : null}
        </View>

        <View style={styles.titleBlock}>
          {entry.brand ? <Text style={styles.brand}>{entry.brand}</Text> : null}
          <Text style={styles.name} accessibilityRole="header">
            {entry.name}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.meta}>
              {[entry.variant, entry.sourceUrl || entry.source !== 'personal' ? categoryLabel[entry.category] : 'Added manually']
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
          {/* Your own photo needs no credit; a catalogue photo does (D43). */}
          <PhotoCredit credit={entry.photoPath || entry.imagePath ? null : entry.imageCredit} sourceUrl={entry.catalogSourceUrl} />
        </View>

        {photoSoon && entry.personalProductId ? <PhotoSoon entry={{ ...entry, personalProductId: entry.personalProductId }} /> : null}
        {notice && !dirty ? <Notice tone="info">{notice}</Notice> : null}
        {confirmInline ? (
          <View style={styles.confirm} accessibilityRole="alert">
            <AppText variant="label">{deleteTitle}</AppText>
            <AppText variant="body">{deleteBody}</AppText>
            <Button label="Delete" variant="danger" onPress={doDelete} loading={remove.isPending} />
            <Button label="Cancel" variant="plain" onPress={() => setConfirmInline(false)} disabled={remove.isPending} />
          </View>
        ) : null}
        {menuInline ? (
          <View style={styles.confirm}>
            <Button label={archived ? 'Bring it back' : 'Archive'} variant="secondary" onPress={toggleArchive} />
            <Button label="Delete from library" variant="danger" onPress={() => { setMenuInline(false); askDelete(); }} />
            <Button label="Cancel" variant="plain" onPress={() => setMenuInline(false)} />
          </View>
        ) : null}
        {archiver.isError ? <Notice>{toAppError(archiver.error).message}</Notice> : null}
        {remove.isError ? <Notice>{toAppError(remove.error).message}</Notice> : null}

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.h2} accessibilityRole="header">
              Yours
            </Text>
            {archived ? (
              <Text style={styles.headHint}>Only you see this</Text>
            ) : (
              <Pressable onPress={() => setPlacesOpen(true)} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
                <Text style={styles.linkLabel}>Where is it?</Text>
              </Pressable>
            )}
          </View>

          {archived ? (
            <ArchivedPanel entry={entry} />
          ) : (
            <>
              {expired && savedBest && savedLeft !== null ? <ExpiredBand entry={entry} bestBefore={savedBest} daysLeft={savedLeft} /> : null}
              {placed.isError ? <Notice>{toAppError(placed.error).message}</Notice> : null}
            </>
          )}

          {form.ownershipStatus === 'finished' ? (
            <TextField
              label="Used up on"
              placeholder="YYYY-MM-DD"
              value={form.finishedAt}
              onChangeText={(v) => set('finishedAt', v)}
              error={errors.finishedAt}
              hint={entry.ownershipStatus !== 'finished' ? 'Leave blank to use today.' : undefined}
              keyboardType="numbers-and-punctuation"
              autoCorrect={false}
              maxLength={10}
              trailing={form.finishedAt !== todayISO() ? <TextAction label="Today" onPress={() => set('finishedAt', todayISO())} /> : null}
            />
          ) : null}

          {editingNote ? (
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
            <View style={styles.noteRow}>
              {note ? (
                <Text style={styles.note} numberOfLines={4}>
                  {note}
                </Text>
              ) : (
                <Text style={styles.noteEmpty}>No note yet</Text>
              )}
              <Pressable onPress={() => setEditingNote(true)} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
                <Text style={styles.linkLabel}>{note ? 'Edit note' : 'Add a note'}</Text>
              </Pressable>
            </View>
          )}

          {form.ownershipStatus !== 'wishlist' ? (
            editingOpened ? (
              <View style={[styles.card, styles.cardStrong]}>
                <View style={styles.cardHead}>
                  <Text style={styles.cardTitle}>Opened</Text>
                  <Pressable onPress={() => setEditingOpened(false)} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
                    <Text style={styles.linkLabel}>Done</Text>
                  </Pressable>
                </View>
                <TextField
                  label="Opened on"
                  placeholder="YYYY-MM-DD"
                  value={form.openedOn}
                  onChangeText={(v) => set('openedOn', v)}
                  error={errors.openedOn}
                  keyboardType="numbers-and-punctuation"
                  autoCorrect={false}
                  maxLength={10}
                  trailing={form.openedOn !== todayISO() ? <TextAction label="Today" onPress={() => set('openedOn', todayISO())} /> : null}
                />
                <AppText variant="label">Lasts after opening</AppText>
                <Chips
                  options={LASTS_MONTHS.map((m) => ({ value: String(m), label: `${m} months` }))}
                  value={form.lastsMonths ? String(form.lastsMonths) : null}
                  onChange={(m) => set('lastsMonths', Number(m))}
                  onClear={() => set('lastsMonths', null)}
                  accessibilityLabel="Lasts after opening"
                  scroll
                />
                <Text style={styles.cardSub}>The open-jar symbol on the packaging says how many months it lasts.</Text>
              </View>
            ) : opensOn ? (
              <View style={[styles.card, styles.cardStrong]}>
                <View style={styles.cardHead}>
                  <View style={styles.cardHeadLeft}>
                    <Icon name="jar" size={26} strokeWidth={1.6} />
                    <View style={styles.flex}>
                      <Text style={styles.cardTitle}>{`Opened ${dateLabel(opensOn)}`}</Text>
                      <Text style={styles.cardSub}>
                        {draft.lastsMonths ? `Lasts ${draft.lastsMonths} months after opening` : 'Add how long it lasts to see its best-before date'}
                      </Text>
                    </View>
                  </View>
                  <Pressable onPress={() => setEditingOpened(true)} accessibilityRole="button" accessibilityLabel="Edit opening date" hitSlop={6} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
                    <Text style={styles.linkLabel}>Edit</Text>
                  </Pressable>
                </View>
                {bestBefore && left !== null ? (
                  <>
                    <View style={styles.track} accessible={false}>
                      <View style={[styles.fill, { width: `${Math.round(used * 100)}%` }]} />
                    </View>
                    <View style={styles.cardFoot}>
                      <Text style={styles.cardStrongText}>{`Best before ${dateLabel(bestBefore)}`}</Text>
                      <Text style={styles.cardSub}>{timeLeftLabel(left)}</Text>
                    </View>
                  </>
                ) : null}
              </View>
            ) : (
              <Pressable
                onPress={() => setEditingOpened(true)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.card, styles.cardDashed, styles.cardHeadLeft, pressed && styles.pressed]}
              >
                <Icon name="jar" size={26} strokeWidth={1.6} />
                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>Opened it? Add the date</Text>
                  <Text style={styles.cardSub}>Get a reminder before it expires.</Text>
                </View>
              </Pressable>
            )
          ) : null}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Would you buy it again?</Text>
            <Chips
              options={REPURCHASE_INTENTS.map((r) => ({ value: r, label: repurchaseLabel[r] }))}
              value={form.repurchaseIntent}
              onChange={(r) => set('repurchaseIntent', r)}
              onClear={() => set('repurchaseIntent', null)}
              accessibilityLabel="Would you buy it again?"
            />
          </View>

          {/* Catalogue products are rated for everyone below; ones added manually keep a private rating. */}
          {!entry.productId ? (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>Your rating</Text>
                <Text style={styles.headHint}>Only you</Text>
              </View>
              <RatingInput value={form.rating} onChange={(r) => set('rating', r)} />
            </View>
          ) : null}
        </View>

        {entry.personalProductId ? <SendToCatalogue personalProductId={entry.personalProductId} quietWhilePending={photoSoon} /> : null}

        {entry.productId ? (
          <>
            <YourReview productId={entry.productId} productName={entry.name} entryId={entry.id} privateRating={entry.rating} />
            <View style={styles.divider} />
            <FromEveryone productId={entry.productId} productName={entry.name} />
          </>
        ) : null}
      </Screen>

      <PlacesSheet
        entry={entry}
        visible={placesOpen && !archived}
        busy={placed.isPending}
        onClose={() => setPlacesOpen(false)}
        onHave={(have) =>
          place(
            have
              ? { ownership_status: 'owned' }
              : { ownership_status: 'finished', usage_status: null, finished_at: entry.finishedAt?.slice(0, 10) === todayISO() ? entry.finishedAt : todayISO() },
          )
        }
        onList={(on) => place({ on_list: on })}
      />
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

/** The wireframe's warm greys for this page. */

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
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  h2: { ...text.lead, color: colors.ink },
  headHint: { ...text.small, color: colors.inkSoft },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 44 },
  note: { flex: 1, fontFamily: fonts.hand, fontSize: 24, lineHeight: 26, color: colors.inkHand, transform: [{ rotate: '-1.5deg' }] },
  noteEmpty: { flex: 1, ...text.bodySm, color: colors.inkSoft },
  link: { minHeight: 32, justifyContent: 'center' },
  linkLabel: { ...text.bodySm, color: colors.ink, textDecorationLine: 'underline' },
  // Cards: hairline by default, black for the opening date, dashed when it's waiting for one.
  card: { gap: space.sm, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 18, borderWidth: 1, borderColor: colors.border },
  cardStrong: { borderWidth: 1.5, borderColor: colors.ink, paddingVertical: space.lg, gap: space.md },
  cardDashed: { borderStyle: 'dashed', borderColor: stone[400] },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.md },
  cardHeadLeft: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  cardTitle: { ...text.strong, color: colors.ink },
  cardSub: { ...text.caption, color: colors.inkSoft },
  cardStrongText: { ...text.name, color: colors.ink },
  cardFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -space.xs },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.rule, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: colors.ink },
  divider: { height: 8, backgroundColor: colors.tile, marginHorizontal: -space.xl },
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
