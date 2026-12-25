import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Animated, LayoutAnimation, Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionToast } from '@/components/action-toast';
import { DraggableShelf, type ShelfDropTarget, type ShelfPageScroll } from '@/components/draggable-shelf';
import { HaveTray, TRAY_HEIGHT, TrayGhost, type TrayItem } from '@/components/have-tray';
import { KindFilter } from '@/components/kind-filter';
import { NeedsCard } from '@/components/needs-you';
import { NoteSheet } from '@/components/note-sheet';
import { openItem } from '@/components/ProductRow';
import { EmptyShelf, EmptyWords, HOME_SPOTS, PillButton } from '@/components/empty-shelf';
import { Bottle, type ShelfProduct } from '@/components/shelf';
import { ErrorState, IconButton, LoadingState, Notice, Screen } from '@/components/ui';
import { Text, TEXT_GROWS_LITTLE } from '@/components/text';
import { SHELF_CAPACITY, type ShelfPlacement } from '@/data/collections';
import type { LibraryEntry } from '@/data/library';
import { undoneMessage, useSaveShelf, useShelfSpots, useUndoLeftHave, useUpdateItem } from '@/data/mutations';
import { useLibrary, useRecentEvents, useShelf } from '@/data/queries';
import { answeredMessage, attentionCards, hiddenMessage, takeBackPatch, type AttentionCard } from '@/domain/attention';
import { CATEGORIES, categoryLabel, type ItemPatch, type ProductCategory } from '@/domain/library';
import { moveId } from '@/domain/profile';
import { useAndroidBack } from '@/lib/use-android-back';
import { undismissCard, useDismissedCards } from '@/lib/dismissed-cards';
import { toAppError } from '@/lib/errors';
import { useReduceMotion } from '@/lib/reduce-motion';
import { useHideTabBar } from '@/lib/tab-bar';
import { useToday } from '@/lib/use-today';
import { colors, fonts, space, stone, text } from '@/theme/tokens';

/** How many of your Have products the empty routine shows as a peek. */
const PEEK_COUNT = 5;
/** How long a shelf that didn't save says so. */
const FAILURE_MS = 8000;

const describeEntry = (e: LibraryEntry) => [e.brand, e.name, e.variant].filter(Boolean).join(', ');

/**
 * Home is your routine: what needs you (expiring, buy again, opened?), then your shelf —
 * the products you use now, every category on one shelf. The Diary moved to Profile (D60).
 * Only your own data; a feed of other people waits until there are followers.
 */
export default function HomeScreen() {
  const library = useLibrary();
  const shelf = useShelf();
  const events = useRecentEvents();
  const dismissed = useDismissedCards();
  const data = useMemo(() => library.data ?? [], [library.data]);
  // `today`: a new day has its own reminders, even when nothing else changed.
  const today = useToday();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- worked out from today's date inside
  const cards = useMemo(() => attentionCards(data, events.data ?? [], dismissed), [data, events.data, dismissed, today]);

  // Archived products (D37) are off the routine and out of Have.
  const owned = useMemo(() => data.filter((e) => e.ownershipStatus === 'owned' && !e.archivedAt), [data]);

  // Your routine as you just made it while that saves, so the shelf doesn't jump back. `waiting`:
  // it's queued behind another save, so it holds even when that one moves the version on.
  const [moved, setMoved] = useState<{ version: number; placements: ShelfPlacement[]; waiting?: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  // The product whose note on the glass is being written (D73).
  const [noteFor, setNoteFor] = useState<string | null>(null);
  // Edit mode, like an iPhone home screen: the routine jiggles, products drag at a touch and show −.
  const [editing, setEditing] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const insets = useSafeAreaInsets();
  // Leaving Home ends edit mode, as leaving the home screen does on a phone.
  // Home always opens on your whole shelf: leaving it also forgets a picked kind (D78).
  const [kind, setKind] = useState<ProductCategory | null>(null);
  useFocusEffect(
    useCallback(
      () => () => {
        setEditing(false);
        setKind(null);
      },
      [],
    ),
  );
  // Rearranging always happens on the whole shelf, so starting edit mode shows All.
  const changeEditing = (on: boolean) => {
    if (on) setKind(null);
    setEditing(on);
  };
  useAndroidBack(editing, () => changeEditing(false));
  const reduceMotion = useReduceMotion();
  const saveRoutine = useSaveShelf();
  // Over the shelf, so it makes room again once read.
  const { isError: shelfFailed, reset: forgetFailure } = saveRoutine;
  useEffect(() => {
    if (!shelfFailed) return undefined;
    const t = setTimeout(forgetFailure, FAILURE_MS);
    return () => clearTimeout(t);
  }, [shelfFailed, forgetFailure]);

  const { arranged, products } = useMemo(() => {
    // The routine holds products in Have (D72); one moved to Want or used up leaves it at once.
    const byId = new Map(data.filter((e) => !e.archivedAt && e.ownershipStatus === 'owned').map((e) => [e.id, e]));
    const items = shelf.shelf?.items ?? [];
    // While a change saves, show what you made (a new order, a note, a product just added from the tray).
    const pending = moved && (moved.waiting || moved.version === (shelf.shelf?.version ?? -1));
    const placements: ShelfPlacement[] = pending
      ? moved.placements
      : items.flatMap((ref) => (ref.libraryItemId ? [{ libraryItemId: ref.libraryItemId, note: ref.note }] : []));
    const list = placements.flatMap(({ libraryItemId: id, note }): ShelfProduct[] => {
      const e = byId.get(id);
      return e
        ? [
            {
              key: e.id,
              uri: e.imageUrl,
              own: e.ownPhoto,
              category: e.category,
              name: e.name,
              sub: e.variant,
              note,
              label: describeEntry(e),
              onPress: () => openItem(e.id),
              onNotePress: editing ? () => setNoteFor(e.id) : undefined,
            },
          ]
        : [];
    });
    return { arranged: list.length > 0, products: list };
  }, [data, shelf.shelf, moved, editing]);

  // The kinds on your shelf, in the app's usual order; picking one shows only those, in your order (D78).
  const kinds = useMemo(() => CATEGORIES.filter((c) => products.some((p) => p.category === c)), [products]);
  const shownKind = !editing && kind && kinds.includes(kind) ? kind : null;
  const shown = useMemo(() => (shownKind ? products.filter((p) => p.category === shownKind) : products), [products, shownKind]);
  const pickKind = (next: ProductCategory | null) => {
    if (!reduceMotion) {
      LayoutAnimation.configureNext({
        duration: 320,
        update: { type: 'easeInEaseOut' },
        create: { type: 'easeInEaseOut', property: 'opacity' },
        delete: { type: 'easeInEaseOut', property: 'opacity' },
      });
    }
    setKind(next);
  };


  // Drag a product on the routine to a new spot: the order saves at once, notes stay put.
  const routine = shelf.shelf;
  // Saves run one at a time: quick taps in the tray queue up, and each save builds on the
  // version the last one returned, so they never conflict with each other.
  // The order and the notes travel together, so a note never undoes a move or the other way round.
  const queue = useRef<{ running: boolean; next: ShelfPlacement[] | null }>({ running: false, next: null });
  // A sheet or a question hands its answer over after it closes: read the shelf as it is by then.
  const latest = useRef({ routine, products });
  useLayoutEffect(() => {
    latest.current = { routine, products };
  });
  const runSave = (placements: ShelfPlacement[], base: { id: string; version: number; name: string } | null) => {
    const name = base?.name ?? 'My shelf';
    // Waits on the save itself: mutate's own callbacks are dropped when you leave Home meanwhile.
    // The first product from the tray creates the routine.
    saveRoutine.mutateAsync({ shelf: base, placements, name }).then(
      (saved) => {
        const next = queue.current.next;
        queue.current.next = null;
        if (next && saved.version !== null) {
          setMoved({ version: saved.version, placements: next });
          runSave(next, { id: saved.id, version: saved.version, name });
        } else {
          queue.current.running = false;
        }
      },
      () => {
        queue.current = { running: false, next: null };
        setMoved(null);
      },
    );
  };
  const saveShelf = (placements: ShelfPlacement[]) => {
    const now = latest.current.routine;
    if (queue.current.running) {
      queue.current.next = placements;
      setMoved({ version: now?.version ?? -1, placements, waiting: true });
      return;
    }
    queue.current.running = true;
    setMoved({ version: now?.version ?? -1, placements });
    runSave(placements, now ? { id: now.id, version: now.version, name: now.name } : null);
  };
  const saveOrder = (ids: string[]) => {
    const notes = new Map(latest.current.products.map((p) => [p.key, p.note ?? null]));
    saveShelf(ids.map((id) => ({ libraryItemId: id, note: notes.get(id) ?? null })));
  };
  // A note on the glass (D73): the routine as it stands, with that one note changed.
  const saveNote = (id: string, note: string | null) =>
    saveShelf(latest.current.products.map((p) => ({ libraryItemId: p.key, note: p.key === id ? note : (p.note ?? null) })));
  const noteProduct = noteFor ? products.find((p) => p.key === noteFor) : undefined;
  // From the Have tray: into the next spot, or the spot it was dropped on.
  const addToRoutine = (key: string, at?: number) => {
    if (products.length >= SHELF_CAPACITY || products.some((p) => p.key === key)) return;
    const ids = products.map((p) => p.key);
    ids.splice(at ?? ids.length, 0, key);
    saveOrder(ids);
    // It goes last, which may be under the tray: show it, once it's drawn.
    if (at === undefined && products.length) setTimeout(() => scroller.current?.scrollToEnd({ animated: !reduceMotion }), 100);
  };
  const moveOnRoutine = (from: number, to: number) => saveOrder(moveId(products.map((p) => p.key), from, to));
  // − removes a product from the routine; it stays in Have. Its note on the glass goes with it, so ask first.
  // The Have tray: everything in Have that isn't on the routine yet (D41).
  const onRoutine = new Set(products.map((p) => p.key));
  const trayItems: TrayItem[] = owned
    .filter((e) => !onRoutine.has(e.id))
    .map((e) => ({ key: e.id, name: e.name, category: e.category, uri: e.imageUrl, own: e.ownPhoto, sub: e.variant, label: describeEntry(e) }));
  const trayOpen = editing;
  useHideTabBar(trayOpen);
  const dropTarget = useRef<ShelfDropTarget>(null);
  // Carrying a product to a ledge out of sight: the shelf scrolls the page through this.
  const place = useRef({ y: 0, content: 0, view: 0, header: 0 });
  const pageScroll = useRef<ShelfPageScroll>({
    edges: () => ({ top: place.current.header, bottom: place.current.header + place.current.view }),
    by: () => 0,
  });
  useLayoutEffect(() => {
    // While you rearrange, the tray covers the bottom of the page.
    const covered = trayOpen ? TRAY_HEIGHT + insets.bottom : 0;
    pageScroll.current = {
      edges: () => ({ top: place.current.header, bottom: place.current.header + place.current.view - covered }),
      by: (dy) => {
        const p = place.current;
        const y = Math.max(0, Math.min(p.content - p.view, p.y + dy));
        const moved = y - p.y;
        if (moved) {
          p.y = y;
          scroller.current?.scrollTo({ y, animated: false });
        }
        return moved;
      },
    };
  });
  const page = useRef<ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const [ghost, setGhost] = useState<TrayItem | null>(null);
  const [ghostAt] = useState(() => new Animated.ValueXY());
  const placeGhost = (at: { x: number; y: number }) => ghostAt.setValue({ x: at.x - origin.current.x - 34, y: at.y - origin.current.y - 110 });

  const removeFromRoutine = (key: string) => {
    const product = products.find((p) => p.key === key);
    const takeOff = () => saveOrder(latest.current.products.map((p) => p.key).filter((k) => k !== key));
    if (!product?.note || process.env.EXPO_OS === 'web') return takeOff();
    Alert.alert(`Remove ${product.name} from your routine?`, 'It stays in Have. Its routine note is deleted.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: takeOff },
    ]);
  };

  // Mark used up and Toss it take the product out of Have, and off the shelf: offer Undo.
  const undo = useUndoLeftHave();
  const takeBack = useUpdateItem();
  const spotsOf = useShelfSpots();
  const [toast, setToast] = useState<{ key: number; message: string; undo?: () => void } | null>(null);
  // The line under the title shows only once something runs under it; at the top it cut the title off from its subtitle.
  const [scrolled, setScrolled] = useState(false);
  const dismissToast = useCallback(() => setToast(null), []);
  const show = (message: string, takeBack?: () => void) => setToast({ key: Date.now(), message, undo: takeBack });
  const beforeAnswer = (card: AttentionCard, patch: ItemPatch) => {
    const before = data.find((e) => e.id === card.itemId);
    if (!before) return undefined;
    const message = answeredMessage(card, patch);
    const failed = (e: unknown) => show(toAppError(e).message);
    if (card.kind !== 'expires') {
      return (version: number) =>
        show(message, () => takeBack.mutateAsync({ id: before.id, version, patch: takeBackPatch(before, patch) }).then(() => show('Undone'), failed));
    }
    // This one took it off the shelf too: Undo puts it back where it stood.
    const spots = spotsOf(before.id);
    const did = patch.archived_at ? 'tossed' : 'usedUp';
    return (version: number) =>
      show(message, () => undo.mutateAsync({ before, version, did, spots }).then((r) => show(undoneMessage(r)), failed));
  };
  const onHidden = (card: AttentionCard) => {
    const message = hiddenMessage(card);
    if (!message) return;
    show(message, () => {
      undismissCard(card.id);
      dismissToast();
    });
  };

  return (
    <View ref={page} style={styles.page}>
      <View
        onLayout={(e) => (place.current.header = e.nativeEvent.layout.height)}
        style={[styles.header, scrolled && styles.headerOver, { paddingTop: insets.top + space.sm }]}
      >
        <View style={styles.titleRow}>
          <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.tabLabel, styles.tabLabelOn, styles.title]} accessibilityRole="header">
            Routine
          </Text>
          {/* A fixed slot on the right, so the pencil, Done or nothing never changes the row's height. */}
          <View style={styles.action}>
            {editing ? (
              <Pressable
                onPress={() => setEditing(false)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.done, pressed && styles.pressed]}
              >
                <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.doneLabel}>Done</Text>
              </Pressable>
            ) : shelf.data && (arranged || owned.length) ? (
              <IconButton icon="edit" iconSize={20} onPress={() => changeEditing(true)} accessibilityLabel="Edit routine" />
            ) : null}
          </View>
        </View>
        {/* A shelf that didn't save says so here, not on the page: that may be scrolled away from it. */}
        {saveRoutine.isError ? (
          <View style={styles.saveFailed}>
            <Notice>
              {/* The latest is on screen already: there's nothing to reload here. */}
              {toAppError(saveRoutine.error).kind === 'conflict'
                ? 'Your routine changed on another device. This is how it is now, so make your change again.'
                : toAppError(saveRoutine.error).message}
            </Notice>
          </View>
        ) : null}
      </View>
      <Screen
        ref={scroller}
        // Under its own header, which covers the status bar already.
        topStrip={false}
        scrollEnabled={!dragging}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          setScrolled(contentOffset.y > 4);
          // While a product is held the shelf does the scrolling, and knows better than this late report.
          if (!dragging) place.current.y = contentOffset.y;
          place.current.content = contentSize.height;
          place.current.view = layoutMeasurement.height;
        }}
        onContentSizeChange={(_w, h) => (place.current.content = h)}
        onLayout={(e) => (place.current.view = e.nativeEvent.layout.height)}
        contentStyle={[styles.content, trayOpen && { paddingBottom: TRAY_HEIGHT + insets.bottom + space.xl }]}
      >
        {arranged ? (
          <Text style={styles.subtitle}>
            {shownKind
              ? `${categoryLabel[shownKind]} · ${shown.length} of ${products.length}`
              : `What you use now · ${products.length} of ${SHELF_CAPACITY}`}
          </Text>
        ) : null}

        {library.isPending || shelf.isPending ? (
          <LoadingState label="Loading your routine" />
        ) : library.isLoadingError ? (
          <ErrorState message={toAppError(library.error).message} onRetry={() => library.refetch()} />
        ) : shelf.isError && !shelf.data ? (
          <ErrorState message={toAppError(shelf.error).message} onRetry={() => shelf.refetch()} />
        ) : !arranged && editing ? (
          // Starting a routine with the tray open: the empty shelf, waiting for the first product.
          <>
            <Text style={styles.editHint}>Tap a product below to add it to your routine</Text>
            <EmptyShelf ledges={HOME_SPOTS} note="pick from what you have" />
          </>
        ) : !arranged ? (
          // No routine yet: an empty shelf, then what to do. With products in Have, a peek at them.
          <>
            <EmptyShelf
              ledges={HOME_SPOTS}
              note={owned.length ? 'pick from what you have' : 'your everyday products go here'}
              notesUnder={{ 1: 'your note here' }}
            />
            {owned.length ? (
              <>
                <View style={styles.peek}>
                  {/* They look like they go on the shelf, so a tap puts one there, with the tray open for more. */}
                  {owned.slice(0, PEEK_COUNT).map((e) => (
                    <Pressable
                      key={e.id}
                      onPress={() => {
                        setEditing(true);
                        addToRoutine(e.id);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${describeEntry(e)} to your routine`}
                      style={({ pressed }) => [styles.peekItem, pressed && styles.pressed]}
                    >
                      <Bottle uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} sub={e.variant} photoHeight={54} />
                      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.peekName} numberOfLines={1}>
                        {e.name}
                      </Text>
                    </Pressable>
                  ))}
                  {owned.length > PEEK_COUNT ? <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.peekMore}>{`+${owned.length - PEEK_COUNT}`}</Text> : null}
                </View>
                <EmptyWords
                  title="Pick what you use every day"
                  body={
                    owned.length === 1
                      ? 'You have 1 product in Have. If you use it every day, add it to your routine.'
                      : `You have ${owned.length} products in Have. Choose up to ${SHELF_CAPACITY} for your routine, then drag them into place.`
                  }
                  action={<PillButton label="Choose from Have" onPress={() => setEditing(true)} />}
                />
              </>
            ) : (
              <EmptyWords
                title="Nothing in your routine yet"
                body="Add what you use every day. It’ll stand here with your notes."
                action={<PillButton label="Find products" onPress={() => router.push('/search')} />}
              />
            )}
            <NeedsCard cards={cards} beforeAnswer={beforeAnswer} onHidden={onHidden} />
          </>
        ) : (
          <>
            {editing ? (
              <Text style={styles.editHint}>Drag to rearrange. Tap − to remove, or a note to write it.</Text>
            ) : (
              // Option E: what needs you, one at a time, above the shelf (DECISIONS.md D36).
              <View style={styles.needs}>
                <NeedsCard cards={cards} beforeAnswer={beforeAnswer} onHidden={onHidden} />
              </View>
            )}
            {!editing && kinds.length > 1 ? (
              <View style={styles.kinds}>
                <KindFilter kinds={kinds} value={shownKind} onChange={pickKind} />
              </View>
            ) : null}
            <View accessibilityLabel="Your routine" style={styles.shelfStart}>
              <DraggableShelf
                products={shown}
                onMove={moveOnRoutine}
                onRemove={removeFromRoutine}
                editing={editing}
                onEditingChange={changeEditing}
                holdToDrag={!shownKind}
                onDragChange={setDragging}
                dropTarget={dropTarget}
                scroll={pageScroll}
              />
            </View>
          </>
        )}
      </Screen>
      {trayOpen ? (
        <HaveTray
          items={trayItems}
          full={products.length >= SHELF_CAPACITY}
          bottomInset={insets.bottom}
          onAdd={(item) => addToRoutine(item.key)}
          onLift={(item, at) => {
            page.current?.measureInWindow((x, y) => {
              origin.current = { x, y };
              placeGhost(at);
            });
            dropTarget.current?.prepare();
            placeGhost(at);
            setDragging(true);
            setGhost(item);
          }}
          onMove={placeGhost}
          onDrop={(item, at, above) => {
            setGhost(null);
            setDragging(false);
            if (above) addToRoutine(item.key, dropTarget.current?.indexAt(at.x, at.y) ?? undefined);
          }}
        />
      ) : null}
      <NoteSheet
        product={noteProduct ? { name: noteProduct.name, note: noteProduct.note ?? null } : null}
        onClose={() => setNoteFor(null)}
        onSave={(note) => noteFor && saveNote(noteFor, note)}
      />
      {toast && !trayOpen ? <ActionToast key={toast.key} message={toast.message} undo={toast.undo} busy={undo.isPending || takeBack.isPending} onDismiss={dismissToast} /> : null}
      {ghost ? (
        <Animated.View pointerEvents="none" style={[styles.ghost, { transform: ghostAt.getTranslateTransform() }]}>
          <TrayGhost item={ghost} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ground },
  header: {
    paddingHorizontal: space.xl,
    backgroundColor: colors.ground,
    borderBottomWidth: 1,
    borderColor: colors.ground,
    zIndex: 1,
  },
  saveFailed: { paddingTop: space.sm, paddingBottom: space.sm },
  headerOver: { borderColor: colors.rule },
  content: { paddingTop: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md, height: 52 },
  action: { height: 52, justifyContent: 'center' },
  title: { paddingBottom: space.sm },
  tabLabel: { ...text.tab, color: stone[500] },
  tabLabelOn: { color: colors.ink },
  done: { height: 40, paddingHorizontal: space.lg, borderRadius: 20, backgroundColor: colors.ink, justifyContent: 'center' },
  doneLabel: { ...text.strong, color: colors.ground },
  editHint: { ...text.caption, color: colors.inkSoft, marginTop: -space.sm },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: -space.md },
  flex: { flex: 1 },
  ghost: { position: 'absolute', left: 0, top: 0, zIndex: 20 },
  subtitle: { ...text.bodySm, color: colors.inkSoft, marginTop: -space.md },
  // The wireframe puts the shelf 4 pt under the "needs you" line; the page's gap is 20.
  // As on the wireframe: the card 14 pt under the subtitle, the shelf close under the card.
  needs: { marginTop: 14 - space.xl },
  shelfStart: { marginTop: 10 - space.xl },
  kinds: { marginTop: 8 - space.xl, marginBottom: -space.sm },
  peek: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: space.xs },
  peekItem: { width: 58, alignItems: 'center', gap: 4 },
  peekName: { fontFamily: fonts.regular, fontSize: 10, color: colors.inkSoft, maxWidth: 58 },
  peekMore: { ...text.caption, color: colors.inkSoft, paddingBottom: 18 },
  pressed: { opacity: 0.5 },
});
