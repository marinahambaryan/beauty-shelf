import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Animated, LayoutAnimation, Pressable, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DraggableShelf, type ShelfDropTarget } from '@/components/draggable-shelf';
import { HaveTray, TRAY_HEIGHT, TrayGhost, type TrayItem } from '@/components/have-tray';
import { KindFilter } from '@/components/kind-filter';
import { NeedsCard } from '@/components/needs-you';
import { NoteSheet } from '@/components/note-sheet';
import { openItem } from '@/components/ProductRow';
import { EmptyShelf, EmptyWords, HOME_SPOTS, PillButton } from '@/components/empty-shelf';
import { Bottle, type ShelfProduct } from '@/components/shelf';
import { ErrorState, IconButton, LoadingState, Notice, Screen } from '@/components/ui';
import { SHELF_CAPACITY } from '@/data/collections';
import type { LibraryEntry } from '@/data/library';
import { useSaveShelf } from '@/data/mutations';
import { useLibrary, useRecentEvents, useShelf } from '@/data/queries';
import { attentionCards } from '@/domain/attention';
import { CATEGORIES, categoryLabel, type ProductCategory } from '@/domain/library';
import { moveId } from '@/domain/profile';
import { useDismissedCards } from '@/lib/dismissed-cards';
import { toAppError } from '@/lib/errors';
import { useReduceMotion } from '@/lib/reduce-motion';
import { useHideTabBar } from '@/lib/tab-bar';
import { colors, fonts, space, stone, text } from '@/theme/tokens';

/** How many of your Have products the empty routine shows as a peek. */
const PEEK_COUNT = 5;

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
  const cards = useMemo(() => attentionCards(data, events.data ?? [], dismissed), [data, events.data, dismissed]);

  // Archived products (D37) are off the routine and out of Have.
  const owned = useMemo(() => data.filter((e) => e.ownershipStatus === 'owned' && !e.archivedAt), [data]);

  // Your routine's order while a drag is being saved, so the shelf doesn't jump back.
  const [moved, setMoved] = useState<{ version: number; ids: string[] } | null>(null);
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
  const reduceMotion = useReduceMotion();
  const saveRoutine = useSaveShelf();

  const { arranged, products } = useMemo(() => {
    // The routine holds products in Have (D72); one moved to Want or used up leaves it at once.
    const byId = new Map(data.filter((e) => !e.archivedAt && e.ownershipStatus === 'owned').map((e) => [e.id, e]));
    const items = shelf.shelf?.items ?? [];
    const notes = new Map(items.map((ref) => [ref.libraryItemId, ref.note]));
    // While a change saves, show the order you made (including a product just added from the tray).
    const pending = moved && moved.version === (shelf.shelf?.version ?? -1);
    const ids = pending ? moved.ids : items.flatMap((ref) => (ref.libraryItemId ? [ref.libraryItemId] : []));
    const list = ids.flatMap((id): ShelfProduct[] => {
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
              note: notes.get(id) ?? null,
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
  const queue = useRef<{ running: boolean; next: string[] | null }>({ running: false, next: null });
  const runSave = (ids: string[], base: { id: string; version: number; name: string } | null) => {
    const notes = new Map((routine?.items ?? []).map((ref) => [ref.libraryItemId, ref.note]));
    const name = base?.name ?? 'My shelf';
    saveRoutine.mutate(
      {
        // The first product from the tray creates the routine.
        shelf: base,
        placements: ids.map((id) => ({ libraryItemId: id, note: notes.get(id) ?? null })),
        name,
      },
      {
        onSuccess: (saved) => {
          const next = queue.current.next;
          queue.current.next = null;
          if (next && saved.version !== null) {
            setMoved({ version: saved.version, ids: next });
            runSave(next, { id: saved.id, version: saved.version, name });
          } else {
            queue.current.running = false;
          }
        },
        onError: () => {
          queue.current = { running: false, next: null };
          setMoved(null);
        },
      },
    );
  };
  const saveOrder = (ids: string[]) => {
    if (queue.current.running) {
      queue.current.next = ids;
      setMoved((m) => ({ version: m?.version ?? routine?.version ?? -1, ids }));
      return;
    }
    queue.current.running = true;
    setMoved({ version: routine?.version ?? -1, ids });
    runSave(ids, routine ? { id: routine.id, version: routine.version, name: routine.name } : null);
  };
  // A note on the glass (D73): the routine as it stands, with that one note changed.
  const saveNote = (id: string, note: string | null) => {
    if (!routine) return;
    saveRoutine.mutate({
      shelf: { id: routine.id, version: routine.version, name: routine.name },
      placements: products.map((p) => ({ libraryItemId: p.key, note: p.key === id ? note : (p.note ?? null) })),
      name: routine.name,
    });
  };
  const noteProduct = noteFor ? products.find((p) => p.key === noteFor) : undefined;
  // From the Have tray: into the next spot, or the spot it was dropped on.
  const addToRoutine = (key: string, at?: number) => {
    if (products.length >= SHELF_CAPACITY || products.some((p) => p.key === key)) return;
    const ids = products.map((p) => p.key);
    ids.splice(at ?? ids.length, 0, key);
    saveOrder(ids);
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
  const page = useRef<ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const [ghost, setGhost] = useState<TrayItem | null>(null);
  const [ghostAt] = useState(() => new Animated.ValueXY());
  const placeGhost = (at: { x: number; y: number }) => ghostAt.setValue({ x: at.x - origin.current.x - 34, y: at.y - origin.current.y - 110 });

  const removeFromRoutine = (key: string) => {
    const product = products.find((p) => p.key === key);
    const rest = products.map((p) => p.key).filter((k) => k !== key);
    if (!product?.note || process.env.EXPO_OS === 'web') return saveOrder(rest);
    Alert.alert(`Remove ${product.name} from your routine?`, 'It stays in Have. Its note on the glass goes.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => saveOrder(rest) },
    ]);
  };

  return (
    <View ref={page} style={styles.page}>
      <View style={[styles.header, { paddingTop: insets.top + space.sm }]}>
        <View style={styles.titleRow}>
          <Text style={[styles.tabLabel, styles.tabLabelOn, styles.title]} accessibilityRole="header">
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
                <Text style={styles.doneLabel}>Done</Text>
              </Pressable>
            ) : arranged || owned.length ? (
              <IconButton icon="edit" iconSize={20} onPress={() => changeEditing(true)} accessibilityLabel="Edit routine" />
            ) : null}
          </View>
        </View>
      </View>
      <Screen
        ref={scroller}
        scrollEnabled={!dragging}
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
        ) : library.isError ? (
          <ErrorState message={toAppError(library.error).message} onRetry={() => library.refetch()} />
        ) : !arranged && editing ? (
          // Starting a routine with the tray open: the empty shelf, waiting for the first product.
          <>
            <Text style={styles.editHint}>Tap a product below to put it on your shelf</Text>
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
                <View style={styles.peek} accessibilityLabel={`In Have: ${owned.map((e) => e.name).join(', ')}`}>
                  {owned.slice(0, PEEK_COUNT).map((e) => (
                    <View key={e.id} style={styles.peekItem}>
                      <Bottle uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} sub={e.variant} photoHeight={54} />
                      <Text style={styles.peekName} numberOfLines={1}>
                        {e.name}
                      </Text>
                    </View>
                  ))}
                  {owned.length > PEEK_COUNT ? <Text style={styles.peekMore}>{`+${owned.length - PEEK_COUNT}`}</Text> : null}
                </View>
                <EmptyWords
                  title="Pick what you use every day"
                  body={`You have ${owned.length} ${owned.length === 1 ? 'product' : 'products'} in Have. Choose up to ${SHELF_CAPACITY} for your shelf, then drag them into place.`}
                  action={<PillButton label="Choose from Have" onPress={() => setEditing(true)} />}
                />
              </>
            ) : (
              <EmptyWords
                title="Nothing on your shelf yet"
                body="Add what you use every day. It’ll stand here with your notes."
                action={<PillButton label="Find products" onPress={() => router.push('/search')} />}
              />
            )}
            <NeedsCard cards={cards} />
          </>
        ) : (
          <>
            {editing ? (
              <Text style={styles.editHint}>Drag to rearrange · − removes a product · tap a note to write or change it</Text>
            ) : (
              // Option E: what needs you, one at a time, above the shelf (DECISIONS.md D36).
              <View style={styles.needs}>
                <NeedsCard cards={cards} />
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
              />
            </View>
            {saveRoutine.isError ? <Notice>{toAppError(saveRoutine.error).message}</Notice> : null}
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
    borderColor: colors.rule,
    zIndex: 1,
  },
  content: { paddingTop: 18 },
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
