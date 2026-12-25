import { onlineManager } from '@tanstack/react-query';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Dimensions, Linking, Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArchivedPanel, ExpiredBand } from '@/components/archive-panel';
import { Icon } from '@/components/icons';
import { ProductPhoto } from '@/components/product-photo';
import { ExpiryRow, LastsPicker, monthsLabel, PackPicker, packLabel, RowBody } from '@/components/expiry';
import { RatingInput } from '@/components/rating';
import { canRate } from '@/domain/rating';
import { FromEveryone, RatingLine, YourReview } from '@/components/reviews';
import { CreditBadge } from '@/components/photo-credit';
import { ShopStack } from '@/components/where-to-buy';
import { PhotoSoon } from '@/components/photo-soon';
import { PlacesSheet, Stickers, type TakeOut } from '@/components/places';
import { onYourList, removeBody } from '@/domain/places';
import { CatalogueStatus, SendToCatalogue } from '@/components/send-to-catalogue';
import { MenuRow } from '@/components/menu-row';
import { ReportRow, ReportSheet } from '@/components/report-problem';
import { Sheet } from '@/components/sheet';
import { Bottle, Polaroid } from '@/components/shelf';
import { StandChoice } from '@/components/stand-choice';
import { WhenPicker } from '@/components/when-picker';
import {
  AppText,
  Button,
  Chips,
  IconButton,
  LoadingState,
  Notice,
  Screen,
  TextAction,
  TextField,
  TopBar,
} from '@/components/ui';
import { Text } from '@/components/text';
import type { LibraryEntry } from '@/data/library';
import type { ShelfSpot } from '@/data/collections';
import { undoneMessage, useDeleteItem, useRemoveWithUndo, useShelfSpots, useUndoLeftHave, useUpdateItem } from '@/data/mutations';
import { keys, useLibrary, useLibraryItem, useRatingSummary } from '@/data/queries';
import {
  archivePatch,
  categoryLabel,
  dateLabel,
  daysUntil,
  expiresOn,
  itemPatch,
  newOnePatch,
  toWantPatch,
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
import { changedElsewhere, toAppError } from '@/lib/errors';
import { anotherOne } from '@/lib/another-one';
import { goBack } from '@/lib/navigation';
import { showToast } from '@/lib/toast';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { useToday } from '@/lib/use-today';
import { colors, fonts, radius, space, stone, text } from '@/theme/tokens';

/** The editor keeps text fields as typed; they are validated on save. */
const REMINDER = 'Get a reminder before it expires';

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
/** What's changed in the editor and not saved yet. */
const typedIn = (form: Form, e: LibraryEntry): Partial<Form> => {
  const saved = toForm(e);
  return Object.fromEntries(Object.entries(form).filter(([k, v]) => v !== saved[k as keyof Form]));
};
const savedDraft = (e: LibraryEntry): ItemDraft => ({ ...toForm(e), finishedAt: e.finishedAt, openedOn: e.openedOn, notes: e.notes });

/** Below the status bar: the photo, the bar with Back and ⋯, and the room the Save bar takes. */
const PHOTO = 270;
const HEADER = 52;
const SAVE_BAR = 140;
/** The same bar above the keyboard, without the room for the home indicator. */
const SAVE_BAR_TYPING = 68;

/** A change made outside the editor starts it fresh, which would lose what's typed in it. */
const saveFirst = () => {
  if (process.env.EXPO_OS === 'web') globalThis.alert?.('Save or discard your changes first');
  else Alert.alert('Save or discard your changes first');
};

/** The editor starts fresh from the newer version, and its own message would go with it. */
const sayChanged = (e: unknown) => {
  if (changedElsewhere(e)) showToast(toAppError(e).message);
};

export default function ItemScreen() {
  const params = useLocalSearchParams<{ id: string; added?: string; existing?: string; partial?: string }>();
  const item = useLibraryItem(params.id);
  // Being removed: it leaves the list before the page has gone back, so the page keeps showing it
  // instead of closing itself as if it had gone by surprise.
  const [removed, setRemoved] = useState<LibraryEntry | null>(null);
  const entry = item.entry ?? removed ?? undefined;
  // Lives here, not in the editor, so it survives the editor starting fresh after a save.
  const [notice, setNotice] = useState<string | null>(() =>
    params.added === '1' && params.partial === '1' ? 'Added. Some details didn’t save — add them below.' : null,
  );
  // Just added from the catalogue or a form: "Added to Want" with Undo, until you change something (D79).
  const [justAdded, setJustAdded] = useState(params.added === '1' && params.partial !== '1');
  // "Added to…" is only true of the entry as it arrived: any change after that ends it.
  const [firstVersion, setFirstVersion] = useState<number | null>(null);
  if (entry && firstVersion === null) setFirstVersion(entry.version);
  const remove = useDeleteItem();
  const removeUndoably = useRemoveWithUndo();
  // After a render, so unsaved changes on a product you removed don't ask to be kept first.
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (leaving) goBack('/profile');
  }, [leaving]);
  // Left while it was still being removed: going back then would close another page.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  // Outside the Editor, which starts fresh after each save, so "Where is it?" stays open (D42).
  const [placesOpen, setPlacesOpen] = useState(false);
  // The editor says whether it has unsaved changes: "Where is it?" waits for them to be saved.
  const [editorDirty, setEditorDirty] = useState(false);
  // What's typed and not saved. The product can change while you write (on another phone, or its
  // photo being cut out in the background); the editor that starts fresh from it gets this back.
  const typed = useRef<{ id: string; changes: Partial<Form> } | null>(null);
  const entryId = entry?.id ?? '';
  const onTyped = useCallback((changes: Partial<Form>) => {
    typed.current = { id: entryId, changes };
  }, [entryId]);
  // Where it stood on the shelf before Archive here, so Bring it back puts it there again.
  const stood = useRef<{ before: LibraryEntry; spots: ShelfSpot[] } | null>(null);
  const onArchived = useCallback((was: { before: LibraryEntry; spots: ShelfSpot[] } | null) => {
    stood.current = was;
  }, []);
  // Also outside the Editor, so a save doesn't jump back to Yours.
  const [tab, setTab] = useState<Tab>('yours');

  useLeaveEmptyPage({
    reads: [item],
    found: Boolean(entry),
    id: params.id,
    gone: 'This product isn’t in your products any more.',
    what: 'This product',
    again: { pathname: '/item/[id]', params },
    refresh: [keys.collections],
  });

  if (!entry) {
    return (
      <Screen bottomInset>
        <TopBar onBack={() => goBack()} />
        <LoadingState label="Loading product" closes />
      </Screen>
    );
  }
  // Back where you came from, with a message (D115). One way out for ⋯, "Where is it?" and Undo.
  // Remove can be undone (D125). Undo of an add, and Remove while offline, happen at once: when
  // that fails the page stays, and says why.
  const removeIt = (message?: string) => {
    setRemoved(entry);
    if (message && onlineManager.isOnline()) {
      removeUndoably(entry);
      return setLeaving(true);
    }
    remove.mutateAsync(entry).then(
      () => {
        if (here.current) goBack('/profile');
        if (message) showToast(message);
      },
      () => setRemoved(null),
    );
  };
  const removeError = remove.isError ? toAppError(remove.error).message : null;
  const asArrived = entry.version === firstVersion;
  // Keyed by version: a save (here or elsewhere) starts the editor fresh from what was stored.
  // "Where is it?" sits beside the editor, not in it: the editor starts fresh after every save,
  // and a sheet inside it went away and slid up again on each switch.
  return (
    <>
      <Editor
      key={`${entry.id}:${entry.version}`}
      entry={entry}
      onDirtyChange={setEditorDirty}
      carried={() => (typed.current?.id === entry.id ? typed.current.changes : {})}
      onTyped={onTyped}
      stood={() => (stood.current?.before.id === entry.id ? stood.current : null)}
      onArchived={onArchived}
      notice={
        notice ??
        (justAdded && asArrived
          ? `Added to ${ownershipLabel[entry.ownershipStatus]}`
          : null) ??
        (params.existing === '1' && asArrived ? `Already in ${ownershipLabel[entry.ownershipStatus]}.` : null)
      }
      onUndo={justAdded && asArrived && !notice ? () => removeIt() : undefined}
      onRemove={() => removeIt(`Removed ${entry.name}`)}
      removing={remove.isPending || removed !== null}
      removeError={removeError}
      onPlacesOpen={(open) => {
        remove.reset();
        setPlacesOpen(open);
      }}
      tab={tab}
      onTab={setTab}
      onSaved={() => {
        setJustAdded(false);
        setNotice(null);
        // Over the page, not in it: it goes by itself and nothing jumps.
        showToast('Changes saved');
      }}
      onReload={() => {
        setNotice(null);
        void item.refetch();
      }}
      />
      {/* Gone with the product, before the page goes back: a sheet can't stay over it. */}
      {item.entry ? (
        <ItemPlaces
          entry={entry}
          visible={placesOpen && !entry.archivedAt}
          dirty={editorDirty}
          onRemove={() => removeIt(`Removed ${entry.name}`)}
          removing={remove.isPending}
          removeError={removeError}
          onClose={() => setPlacesOpen(false)}
        />
      ) : null}
    </>
  );
}

/** "Where is it?" for one library entry (D42, D71): Have and Want save at once. */
function ItemPlaces({
  entry,
  visible,
  dirty,
  onRemove,
  removing,
  removeError,
  onClose,
}: {
  entry: LibraryEntry;
  visible: boolean;
  dirty: boolean;
  onRemove: () => void;
  removing: boolean;
  removeError: string | null;
  onClose: () => void;
}) {
  const placed = useUpdateItem();
  const undo = useUndoLeftHave();
  const spotsOf = useShelfSpots();
  // As it was before "I used it up" here, for "Not used up?": back in its place on the shelf too.
  const left = useRef<{ before: LibraryEntry; spots: ShelfSpot[] } | null>(null);
  // "Done" while it's still saving: the message in the sheet would wait unseen until it's opened again.
  const open = useRef(visible);
  useEffect(() => {
    open.current = visible;
  }, [visible]);
  const sayClosed = (e: unknown) => {
    if (!open.current) showToast(toAppError(e).message);
  };
  const place = (patch: ItemPatch) => {
    if (dirty) return saveFirst();
    undo.reset();
    const was = patch.ownership_status === 'finished' ? { before: entry, spots: spotsOf(entry.id) } : null;
    placed.mutate({ id: entry.id, version: entry.version, patch }, { onSuccess: () => (left.current = was), onError: sayClosed });
  };
  const askDelete = () => {
    const title = `Remove ${entry.name} from your products?`;
    if (process.env.EXPO_OS === 'web') {
      if (globalThis.confirm?.(`${title} ${removeBody(entry, spotsOf(entry.id).length > 0)}`)) onRemove();
      return;
    }
    Alert.alert(title, removeBody(entry, spotsOf(entry.id).length > 0), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: onRemove },
    ]);
  };
  // Have off (D71): used it up, or never had it? Only a used-up product goes in Empties.
  const usedUp = () =>
    place({ ownership_status: 'finished', usage_status: null, finished_at: entry.finishedAt?.slice(0, 10) === todayISO() ? entry.finishedAt : todayISO() });
  const neverHad = () => {
    if (onYourList(entry)) return place(toWantPatch);
    Alert.alert(`Where should ${entry.name} go?`, 'Move it to Want, or remove it from your products.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Move to Want', onPress: () => place(toWantPatch) },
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
    const was = left.current;
    if (to === 'owned' && was) {
      if (dirty) return saveFirst();
      placed.reset();
      return undo.mutate(
        { before: was.before, version: entry.version, did: 'usedUp', spots: was.spots },
        {
          onSuccess: (r) => {
            left.current = null;
            if (!r.whole) showToast(undoneMessage(r));
          },
          onError: sayClosed,
        },
      );
    }
    place({ ...(to === 'wishlist' ? toWantPatch : { ownership_status: to }), finished_at: null });
  };
  return (
    <PlacesSheet
      entry={entry}
      visible={visible}
      busy={placed.isPending || undo.isPending || removing}
      error={placed.isError || undo.isError ? toAppError(placed.error ?? undo.error).message : removeError}
      onClose={onClose}
      onHave={(have) => (have ? place({ ownership_status: 'owned', ...(entry.ownershipStatus === 'finished' ? newOnePatch : {}) }) : turnHaveOff())}
      // Only in Want: out of it means out of your products, so it asks.
      onList={(on) => (!on && entry.ownershipStatus === 'wishlist' ? askDelete() : place({ on_list: on }))}
      onUsedUp={usedUp}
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
  carried,
  onTyped,
  stood,
  onArchived,
  onPlacesOpen: setPlacesOpen,
  tab,
  onTab,
  notice,
  onUndo,
  onRemove,
  removing,
  removeError,
  onSaved,
  onReload,
}: {
  entry: LibraryEntry;
  onDirtyChange: (dirty: boolean) => void;
  /** Unsaved changes from before the product changed underneath. */
  carried: () => Partial<Form>;
  onTyped: (changes: Partial<Form>) => void;
  /** It, and its places on the shelf, before Archive was tapped on this page. */
  stood: () => { before: LibraryEntry; spots: ShelfSpot[] } | null;
  onArchived: (was: { before: LibraryEntry; spots: ShelfSpot[] } | null) => void;
  onPlacesOpen: (open: boolean) => void;
  tab: Tab;
  onTab: (tab: Tab) => void;
  notice: string | null;
  /** Takes back an add that just happened: the product leaves your products again. */
  onUndo?: () => void;
  /** Removes it from your products, once asked, and goes back. */
  onRemove: () => void;
  removing: boolean;
  removeError: string | null;
  onSaved: () => void;
  onReload: () => void;
}) {
  const [form, setForm] = useState<Form>(() => ({ ...toForm(entry), ...carried() }));
  const [errors, setErrors] = useState<{ notes?: string; finishedAt?: string; openedOn?: string }>({});
  const [confirmInline, setConfirmInline] = useState(false);
  const [open, setOpen] = useState<Open>(() => (carried().notes === undefined ? null : 'note'));
  const toggle = (row: Exclude<Open, null>) => setOpen((o) => (o === row ? null : row));
  const [menuOpen, setMenuOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const update = useUpdateItem({ keepsEdits: true });
  useToday();
  const archiver = useUpdateItem();
  const unarchive = useUndoLeftHave();
  const spotsOf = useShelfSpots();

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    // What was wrong with it goes as soon as it's changed.
    setErrors((e) => (key in e ? { ...e, [key]: undefined } : e));
  };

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
  // Said only on the line that's still missing: a reminder needs both the date and how long it lasts.
  const asksReminder = !bestBefore && form.ownershipStatus === 'owned' && !entry.archivedAt;

  const save = () => {
    const nextErrors = {
      notes: notes.success ? undefined : notes.error.issues[0]?.message,
      finishedAt: finished.success ? undefined : finished.error.issues[0]?.message,
      openedOn: opened.success ? undefined : opened.error.issues[0]?.message,
    };
    setErrors(nextErrors);
    if (nextErrors.notes || nextErrors.finishedAt || nextErrors.openedOn) {
      // Open the field itself, so it stays open when the message goes.
      return setOpen(nextErrors.notes ? 'note' : nextErrors.finishedAt ? 'finished' : 'opened');
    }
    // Waits on the save itself: this editor is replaced by a fresh one as soon as it's stored.
    // Left meanwhile, a failure is still said (unseen-failures.ts).
    onTyped({}); // Stored now, so the fresh editor shows it as saved.
    update.mutateAsync({ id: entry.id, version: entry.version, patch }).then(onSaved, () => onTyped(typedIn(form, entry)));
  };

  const deleteTitle = `Remove ${entry.name} from your products?`;
  const deleteBody = removeBody(entry, spotsOf(entry.id).length > 0);
  const askDelete = () => {
    if (process.env.EXPO_OS === 'web') return setConfirmInline(true);
    Alert.alert(deleteTitle, deleteBody, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: onRemove },
    ]);
  };

  const conflict = update.isError && toAppError(update.error).kind === 'conflict';
  const note = form.notes.trim();
  const opensOn = draft.openedOn;
  const usedUp = form.ownershipStatus === 'finished';
  // "Where is it?" lives beside the editor (ItemPlaces); it waits while there are unsaved changes.
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => onTyped(typedIn(form, entry)), [form, entry, onTyped]);
  // ⋯ → Archive in one tap; the reason is optional and added on the page (D37).
  const archived = Boolean(entry.archivedAt);
  const bringBack = () => {
    if (dirty) return saveFirst();
    const was = stood();
    if (was?.spots.length) {
      unarchive.mutateAsync({ before: was.before, version: entry.version, did: 'tossed', spots: was.spots }).then((r) => {
        onArchived(null);
        showToast(undoneMessage(r));
      }, sayChanged);
      return;
    }
    archiver.mutateAsync({ id: entry.id, version: entry.version, patch: restorePatch() }).then(
      () => showToast(`Back in ${ownershipLabel[entry.ownershipStatus]}`),
      sayChanged,
    );
  };
  const archive = (reason?: 'expired') => {
    if (dirty) return saveFirst();
    const spots = spotsOf(entry.id);
    archiver.mutateAsync({ id: entry.id, version: entry.version, patch: archivePatch(reason) }).then(() => onArchived({ before: entry, spots }), sayChanged);
  };
  // A spare, or another shade or size: the product's shades when it's in the catalogue, else New product filled in.
  const addAnother = () => {
    if (dirty) return saveFirst();
    router.push(
      entry.productId && entry.productIsPublic !== false
        ? { pathname: '/add/[productId]', params: { productId: entry.productId, another: '1' } }
        : anotherOne({ brand: entry.brand, name: entry.name, category: entry.category, variant: entry.variant }),
    );
  };
  const savedBest = expiresOn(entry.openedOn, entry.lastsMonths, entry.packExpiresOn);
  const savedLeft = savedBest ? daysUntil(savedBest) : null;
  const expired = !archived && entry.ownershipStatus === 'owned' && savedBest && savedLeft !== null && savedLeft < 0;
  const photoSoon = Boolean(entry.personalProductId && entry.sourceUrl && !entry.imageUrl && !entry.productId);
  const discard = () => {
    setForm(toForm(entry));
    setErrors({});
    setOpen(null);
    // Removed on another device: fetch, so it leaves this one too.
    if (update.isError && toAppError(update.error).kind === 'not_found') onReload();
    // "Nothing was saved" goes with the changes it was about.
    update.reset();
  };
  // Leaving with unsaved changes, by Back or a swipe, asks first; not while they save, or when
  // the product itself is being removed.
  usePreventRemove(dirty && !update.isPending && !removing, ({ repeat }) => {
    const leave = () => {
      discard();
      repeat();
    };
    if (process.env.EXPO_OS === 'web') {
      if (globalThis.confirm?.('Discard your changes? They aren’t saved yet.')) leave();
      return;
    }
    Alert.alert('Discard your changes?', 'They aren’t saved yet.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: leave },
    ]);
  });
  // For the choices on this page that save at once (photo, archive, past its date).
  const ready = () => {
    if (dirty) saveFirst();
    return !dirty;
  };
  // The shops fanned out on the photo fold back when you do something else: starting them afresh closes them.
  const [shopsKey, setShopsKey] = useState(0);
  const foldShops = () => setShopsKey((k) => k + 1);
  // Once the photo has scrolled away, Back and ⋯ sit on a white bar, so the page doesn't run under the clock.
  const [pastPhoto, setPastPhoto] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  // A calendar or wheel opens at the bottom of its row: bring it above the Save bar, keeping its top in view.
  const revealOpened = (y: number, height: number) => {
    const over = y + height + space.lg - (Dimensions.get('window').height - insets.bottom - SAVE_BAR);
    const by = Math.min(over, y - insets.top - HEADER - space.lg);
    if (by > 0) scroller.current?.scrollTo({ y: offset.current + by, animated: true });
  };
  const summary = useRatingSummary(entry.productId);
  const library = useLibrary();
  const reviewCount = summary.data?.reviews ?? 0;
  const tabs = Boolean(entry.productId);
  const onReviews = tabs && tab === 'reviews';

  return (
    <View style={styles.root}>
      {/* Stays put while the page scrolls. First here, so a screen reader starts with Back. */}
      <View style={[styles.header, { height: insets.top + HEADER }, pastPhoto && styles.headerSolid]} pointerEvents="box-none">
        <IconButton icon="back" tone="white" size={44} iconSize={20} onPress={() => goBack()} accessibilityLabel="Back" />
        <IconButton icon="more" tone="white" size={44} iconSize={20} onPress={() => setMenuOpen(true)} accessibilityLabel="More" busy={archiver.isPending || unarchive.isPending || removing} />
      </View>
      <Screen
        ref={scroller}
        // The bar above does this here.
        topStrip={false}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
          setPastPhoto(offset.current > PHOTO - HEADER);
        }}
        onScrollBeginDrag={foldShops}
        bottomInset
        keyboardBar={dirty || update.isError ? SAVE_BAR_TYPING : 0}
        contentStyle={[styles.content, { paddingTop: 0, paddingBottom: insets.bottom + (dirty || update.isError || open ? SAVE_BAR : space.xxxl) }]}
      >
        {/* A tap on the photo that nothing on it takes folds the shops back. */}
        <View style={[styles.hero, { height: insets.top + PHOTO }]} onStartShouldSetResponder={() => true} onResponderRelease={foldShops}>
          <View
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={[styles.heroArt, { top: insets.top + 44 }]}
          >
            {entry.imageUrl && entry.ownPhoto ? (
              // Your own photo stands as a Polaroid here too (D63).
              <Polaroid uri={entry.imageUrl} name={entry.name} height={200} />
            ) : entry.imageUrl ? (
              <ProductPhoto
                uri={entry.imageUrl}
                style={StyleSheet.absoluteFill}
                fallback={<Bottle uri={null} category={entry.category} name={entry.name} sub={entry.variant} scale={2} />}
              />
            ) : (
              <Bottle uri={null} category={entry.category} name={entry.name} sub={entry.variant} scale={2} />
            )}
          </View>
          <Stickers entry={entry} onPress={() => setPlacesOpen(true)} />
          {/* Your own photo needs no credit; a catalogue photo does (D43), now as an ⓘ on the photo. */}
          <CreditBadge credit={entry.ownPhoto || entry.ownCutout ? null : entry.imageCredit} sourceUrl={entry.catalogSourceUrl} />
          {entry.productId ? (
            <ShopStack key={shopsKey} productId={entry.productId} productName={entry.name} top={insets.top + 60} />
          ) : entry.sourceUrl ? (
            <ShopStack key={shopsKey} productId={null} own={entry.sourceUrl} productName={entry.name} top={insets.top + 60} />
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
              <Pressable
                style={({ pressed }) => [styles.inCatalogue, pressed && styles.pressed]}
                hitSlop={8}
                onPress={() =>
                  Alert.alert('Only you see it for now', 'Once we’ve checked it, others can find it in search. Your notes and dates stay private.', [{ text: 'OK' }])
                }
                accessibilityRole="button"
                accessibilityLabel="Only you for now. What this means"
              >
                <Icon name="lock" size={13} strokeWidth={2.4} />
                <Text style={styles.inCatalogueLabel}>Only you for now</Text>
              </Pressable>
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
              label={entry.imageUrl ? 'Find a better photo' : 'Find a photo'}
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
                onChange={(look) => ready() && update.mutate({ id: entry.id, version: entry.version, patch: { show_polaroid: look === 'polaroid' } })}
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
                onPress={() => ready() && update.mutate({ id: entry.id, version: entry.version, patch: { keep_own_photo: !entry.keepOwnPhoto } })}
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
                  onPress={() => {
                    foldShops();
                    onTab(value);
                  }}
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
            {onUndo ? <TextAction label="Undo" onPress={onUndo} disabled={removing} /> : null}
          </View>
        ) : null}
        {confirmInline ? (
          <View style={styles.confirm} accessibilityRole="alert">
            <AppText variant="label">{deleteTitle}</AppText>
            <AppText variant="body">{deleteBody}</AppText>
            <Button label="Remove" variant="danger" onPress={onRemove} loading={removing} />
            <Button label="Cancel" variant="plain" onPress={() => setConfirmInline(false)} disabled={removing} />
          </View>
        ) : null}
        {archiver.isError || unarchive.isError ? <Notice>{toAppError(archiver.error ?? unarchive.error).message}</Notice> : null}
        {removeError ? <Notice>{removeError}</Notice> : null}

        {onReviews && entry.productId ? (
          <FromEveryone
            bare
            productId={entry.productId}
            productName={entry.name}
            mine={<YourReview productId={entry.productId} productName={entry.name} entryId={entry.id} privateRating={entry.rating} unsaved={dirty} canRate={canRate(library.data ?? [entry], entry.productId)} />}
          />
        ) : (
          <>
            <View style={styles.section}>
              {archived ? (
                <ArchivedPanel onBringBack={bringBack} bringing={archiver.isPending || unarchive.isPending} entry={entry} ready={ready} />
              ) : (
                <>
                  {expired && savedBest && savedLeft !== null ? <ExpiredBand onToss={() => archive('expired')} busy={archiver.isPending} entry={entry} bestBefore={savedBest} daysLeft={savedLeft} /> : null}
                </>
              )}

              {/* The next step for something you want, in sight; the sticker's sheet and the swipe on Profile do the same. */}
              {!archived && entry.ownershipStatus === 'wishlist' ? (
                <Button
                  label="I have it now"
                  variant="secondary"
                  loading={archiver.isPending}
                  onPress={() => {
                    if (!ready()) return;
                    archiver.mutateAsync({ id: entry.id, version: entry.version, patch: { ownership_status: 'owned' } }).then(
                      () => showToast('Moved to Have'),
                      sayChanged,
                    );
                  }}
                  accessibilityHint="Moves it to Have"
                />
              ) : null}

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
                {usedUp ? (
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
                      onCalendar={revealOpened}
                    />
                  </Detail>
                ) : null}

                {form.ownershipStatus !== 'wishlist' ? (
                  <>
                    <Detail
                      label="Opened"
                      value={opensOn ? dateLabel(opensOn) : usedUp || entry.archivedAt ? 'Add' : 'Add the date'}
                      sub={!opensOn && form.lastsMonths && asksReminder ? REMINDER : undefined}
                      open={open === 'opened' || Boolean(errors.openedOn)}
                      onPress={() => toggle('opened')}
                    >
                      <View style={styles.whenGap}>
                        <WhenPicker
                          question="About when did you open it?"
                          value={/^\d{4}-\d{2}-\d{2}$/.test(form.openedOn) ? form.openedOn : null}
                          onChange={(iso) => set('openedOn', iso)}
                          onCalendar={revealOpened}
                        />
                        {form.openedOn ? (
                          // A link, like Exact date: in bold it read as a fact that contradicts the date.
                          <Pressable onPress={() => set('openedOn', '')} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
                            <Text style={styles.linkText}>{usedUp ? 'Remove the date' : 'I haven’t opened it yet'}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </Detail>
                    {/* How long it lasts and the date on the pack, each opening in place (D50). An empty one isn't asked. */}
                    {!usedUp || form.lastsMonths || open === 'lasts' ? (
                      <ExpiryRow
                        label="After opening"
                        value={form.lastsMonths ? monthsLabel(form.lastsMonths) : 'Add'}
                        sub={opensOn && !form.lastsMonths && asksReminder ? REMINDER : undefined}
                        jar={form.lastsMonths}
                        open={open === 'lasts'}
                        onPress={() => toggle('lasts')}
                        onOpened={revealOpened}
                      >
                        <LastsPicker value={form.lastsMonths} onChange={(m) => set('lastsMonths', m)} usual={null} />
                      </ExpiryRow>
                    ) : null}
                    {!usedUp || form.packExpiresOn || open === 'pack' ? (
                      <ExpiryRow
                        label="Date on the pack"
                        value={form.packExpiresOn ? packLabel(form.packExpiresOn) : 'Add'}
                        open={open === 'pack'}
                        onPress={() => toggle('pack')}
                        onOpened={revealOpened}
                      >
                        <PackPicker value={form.packExpiresOn} onChange={(iso) => set('packExpiresOn', iso)} />
                      </ExpiryRow>
                    ) : null}
                    {!usedUp && bestBefore && left !== null ? <Detail label="Best before" value={dateLabel(bestBefore)} sub={timeLeftLabel(left)} /> : null}
                  </>
                ) : null}

                {/* Only once you've had it: a product you just want has nothing to buy again or rate yet (23 Nov). */}
                {form.ownershipStatus !== 'wishlist' ? (
                  <>
                    <Detail
                      label="Buy again?"
                      value={form.repurchaseIntent ? repurchaseLabel[form.repurchaseIntent] : 'Add'}
                      open={open === 'again'}
                      onPress={() => toggle('again')}
                      onOpened={revealOpened}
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
                        value={form.rating ? `${form.rating} of 5` : 'Add'}
                        open={open === 'rating'}
                        onPress={() => toggle('rating')}
                        onOpened={revealOpened}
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

      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
        {(close) => (
          <>
            {archived ? null : (
              <>
                <MenuRow icon="have" title="Where is it?" sub="Have, Want or Empties" onPress={() => close(() => setPlacesOpen(true))} />
                <MenuRow icon="plus" title="Add another one" sub="A spare, or another shade or size" onPress={() => close(addAnother)} />
              </>
            )}
            <MenuRow
              icon="archive"
              title={archived ? 'Bring it back' : 'Archive'}
              sub={archived ? `To ${ownershipLabel[entry.ownershipStatus]}` : 'Put it away without using it up'}
              onPress={() => close(archived ? bringBack : () => archive())}
            />
            {/* Not while only you see it: an admin looks at it anyway before it's published (D88). */}
            {entry.productId && entry.productIsPublic !== false ? <ReportRow onPress={() => close(() => setReporting(true))} /> : null}
            <MenuRow icon="trash" title="Remove from my products" sub="With your note, dates and photo" danger last onPress={() => close(askDelete)} />
          </>
        )}
      </Sheet>
      {entry.productId ? <ReportSheet visible={reporting} onClose={() => setReporting(false)} productId={entry.productId} productName={entry.name} /> : null}

      {dirty || update.isError ? (
        // Above the keyboard while you write a note: behind it, nothing showed how to save.
        <View style={[styles.saveBar, keyboard ? { bottom: keyboard, paddingBottom: space.md } : { paddingBottom: insets.bottom + space.md }]}>
          {update.isError ? (
            <Notice>{conflict ? 'This changed on another device. Reload to see that; what you typed stays.' : toAppError(update.error).message}</Notice>
          ) : null}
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
  onOpened,
  children,
}: {
  label: string;
  value: string;
  sub?: string;
  open?: boolean;
  onPress?: () => void;
  /** Where the opened part is on screen, so the page can bring it above the Save bar. */
  onOpened?: (y: number, height: number) => void;
  children?: ReactNode;
}) {
  const content = (
    <>
      <Text style={styles.detailLabel}>{label}</Text>
      <View style={styles.detailRight}>
        <Text style={[styles.detailValue, value === 'Add' && styles.detailEmpty]}>{value}</Text>
        {sub ? <Text style={[styles.cardSub, { textAlign: 'right' }]}>{sub}</Text> : null}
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
      {open && children ? (
        <RowBody onOpened={onOpened} style={styles.detailEditor}>
          {children}
        </RowBody>
      ) : null}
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
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    paddingHorizontal: 12,
    paddingBottom: 4,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  headerSolid: { backgroundColor: colors.ground, borderBottomWidth: 1, borderColor: colors.rule },
  link: { alignSelf: 'flex-start', paddingVertical: space.xs },
  linkText: { ...text.strong, fontSize: 13, color: colors.ink, textDecorationLine: 'underline' },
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
  detailLabel: { flexShrink: 0, maxWidth: '55%', ...text.body, color: colors.ink },
  detailRight: { flex: 1, alignItems: 'flex-end' },
  detailValue: { ...text.strong, color: colors.ink, textAlign: 'right' },
  // Nothing there yet: quiet, like After opening's own "Add".
  detailEmpty: { color: colors.inkSoft },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  chevronSpace: { width: 16 },
  detailEditor: { gap: space.md, paddingBottom: space.lg },
  noteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 44 },
  // Handwriting draws a little past its measured width: room for the last letter.
  note: { flex: 1, paddingRight: 8, fontFamily: fonts.hand, fontSize: 24, lineHeight: 26, color: colors.inkHand, transform: [{ rotate: '-1.5deg' }] },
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
