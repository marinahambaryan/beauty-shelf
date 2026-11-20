import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Animated, Pressable, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Diary } from '@/components/diary';
import { DraggableShelf, type ShelfDropTarget } from '@/components/draggable-shelf';
import { HaveTray, TRAY_HEIGHT, TrayGhost, type TrayItem } from '@/components/have-tray';
import { NeedsCard } from '@/components/needs-you';
import { openItem } from '@/components/ProductRow';
import { EmptyShelf, EmptyWords, HOME_SPOTS, PillButton } from '@/components/empty-shelf';
import { Bottle, type ShelfProduct } from '@/components/shelf';
import { ErrorState, IconButton, LoadingState, Notice, Screen, TextAction } from '@/components/ui';
import { SHELF_CAPACITY } from '@/data/collections';
import type { LibraryEntry } from '@/data/library';
import { useSaveShelf } from '@/data/mutations';
import { useLibrary, useRecentEvents, useShelf } from '@/data/queries';
import { attentionCards } from '@/domain/attention';
import { diaryGroups } from '@/domain/events';
import { moveId } from '@/domain/profile';
import { useDismissedCards } from '@/lib/dismissed-cards';
import { toAppError } from '@/lib/errors';
import { useHideTabBar } from '@/lib/tab-bar';
import { colors, fonts, space, stone, text } from '@/theme/tokens';

/** How many of your Have products the empty routine shows as a peek. */
const PEEK_COUNT = 5;

const describeEntry = (e: LibraryEntry) => [e.brand, e.name, e.variant].filter(Boolean).join(', ');

type HomeTab = 'routine' | 'diary';

/**
 * Home has two tabs. Routine: what needs you (expiring, buy again, opened?), then your
 * shelf — the products you use now, every category on one shelf — and how many products
 * you want, have and have used up. Diary: everything you did, newest first.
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
  // Edit mode, like an iPhone home screen: the routine jiggles, products drag at a touch and show −.
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<HomeTab>('routine');
  const scroller = useRef<ScrollViewInstance>(null);
  const insets = useSafeAreaInsets();
  // Switching tabs starts each one from the top, so the tabs stay where your finger is.
  const showTab = (next: HomeTab) => {
    setEditing(false);
    if (next === tab) return;
    scroller.current?.scrollTo({ y: 0, animated: false });
    setTab(next);
  };
  // Leaving Home ends edit mode, as leaving the home screen does on a phone.
  useFocusEffect(useCallback(() => () => setEditing(false), []));
  const saveRoutine = useSaveShelf();

  const { arranged, products } = useMemo(() => {
    const byId = new Map(data.filter((e) => !e.archivedAt).map((e) => [e.id, e]));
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
              category: e.category,
              name: e.name,
              sub: e.variant,
              note: notes.get(id) ?? null,
              label: describeEntry(e),
              onPress: () => openItem(e.id),
            },
          ]
        : [];
    });
    return { arranged: list.length > 0, products: list };
  }, [data, shelf.shelf, moved]);

  const diary = useMemo(
    () => diaryGroups(events.data ?? [], new Map(data.map((e) => [e.id, { name: e.name, imageUrl: e.imageUrl, category: e.category }]))),
    [events.data, data],
  );

  // Notes on the glass are written in the shelf editor; everything else happens here (D41).
  const editNotes = () =>
    router.push(shelf.shelf ? { pathname: '/shelf', params: { id: shelf.shelf.id } } : '/shelf');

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
    .map((e) => ({ key: e.id, name: e.name, category: e.category, uri: e.imageUrl, sub: e.variant, label: describeEntry(e) }));
  const trayOpen = editing && tab === 'routine';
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
          <View style={styles.tabs} accessibilityRole="tablist">
            {(['routine', 'diary'] as const).map((t) => (
              <Pressable
                key={t}
                onPress={() => showTab(t)}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t }}
                hitSlop={8}
                style={({ pressed }) => [styles.tab, tab === t && styles.tabOn, pressed && styles.pressed]}
              >
                <Text style={[styles.tabLabel, tab === t && styles.tabLabelOn]}>{t === 'routine' ? 'Routine' : 'Diary'}</Text>
              </Pressable>
            ))}
          </View>
          {/* A fixed slot on the right, so the pencil, Done or nothing never changes the row's height. */}
          <View style={styles.action}>
            {tab === 'diary' ? null : editing ? (
              <Pressable
                onPress={() => setEditing(false)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.done, pressed && styles.pressed]}
              >
                <Text style={styles.doneLabel}>Done</Text>
              </Pressable>
            ) : arranged || owned.length ? (
              <IconButton icon="edit" iconSize={20} onPress={() => setEditing(true)} accessibilityLabel="Edit routine" />
            ) : null}
          </View>
        </View>
      </View>
      <Screen
        ref={scroller}
        scrollEnabled={!dragging}
        contentStyle={[styles.content, trayOpen && { paddingBottom: TRAY_HEIGHT + insets.bottom + space.xl }]}
      >
        {tab === 'diary' ? (
          <Text style={styles.subtitle}>Everything you did, newest first</Text>
        ) : arranged ? (
          <Text style={styles.subtitle}>{`What you use now · ${products.length} of ${SHELF_CAPACITY}`}</Text>
        ) : null}

        {library.isPending || shelf.isPending ? (
          <LoadingState label="Loading your routine" />
        ) : library.isError ? (
          <ErrorState message={toAppError(library.error).message} onRetry={() => library.refetch()} />
        ) : tab === 'diary' ? (
          events.isError ? (
            <ErrorState message={toAppError(events.error).message} onRetry={() => events.refetch()} />
          ) : events.isPending ? (
            <LoadingState label="Loading your diary" />
          ) : (
            <Diary groups={diary} />
          )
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
                      <Bottle uri={e.imageUrl} category={e.category} name={e.name} sub={e.variant} photoHeight={54} />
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
              <View style={styles.editRow}>
                <Text style={[styles.editHint, styles.flex]}>Drag to rearrange · − removes a product (it stays in Have)</Text>
                <TextAction label="Notes" onPress={editNotes} accessibilityLabel="Edit the notes on your routine" />
              </View>
            ) : (
              // Option E: what needs you, one at a time, above the shelf (DECISIONS.md D36).
              <View style={styles.needs}>
                <NeedsCard cards={cards} />
              </View>
            )}
            <View accessibilityLabel="Your routine" style={styles.shelfStart}>
              <DraggableShelf
                products={products}
                onMove={moveOnRoutine}
                onRemove={removeFromRoutine}
                editing={editing}
                onEditingChange={setEditing}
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
  tabs: { flexDirection: 'row', alignItems: 'flex-end', gap: 24 },
  tab: { paddingBottom: space.sm, borderBottomWidth: 3, borderColor: 'transparent' },
  tabOn: { borderColor: colors.ink },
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
  peek: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: space.xs },
  peekItem: { width: 58, alignItems: 'center', gap: 4 },
  peekName: { fontFamily: fonts.regular, fontSize: 10, color: colors.inkSoft, maxWidth: 58 },
  peekMore: { ...text.caption, color: colors.inkSoft, paddingBottom: 18 },
  pressed: { opacity: 0.5 },
});
