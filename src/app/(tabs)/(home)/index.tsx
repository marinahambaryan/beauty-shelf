import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Diary } from '@/components/diary';
import { DraggableShelf } from '@/components/draggable-shelf';
import { NeedsRow, NeedsSheet, NeedsSummary } from '@/components/needs-you';
import { openItem } from '@/components/ProductRow';
import { ledgesOf, ShelfLedge, type ShelfProduct } from '@/components/shelf';
import { AppText, Button, ErrorState, IconButton, LoadingState, Notice, Screen } from '@/components/ui';
import { SHELF_CAPACITY } from '@/data/collections';
import type { LibraryEntry } from '@/data/library';
import { useSaveShelf } from '@/data/mutations';
import { useLibrary, useRecentEvents, useShelf } from '@/data/queries';
import { attentionCards } from '@/domain/attention';
import { diaryGroups } from '@/domain/events';
import { OWNERSHIP_STATUSES, ownershipLabel, type OwnershipStatus } from '@/domain/library';
import { moveId } from '@/domain/profile';
import { useDismissedCards } from '@/lib/dismissed-cards';
import { toAppError } from '@/lib/errors';
import { colors, fonts, radius, space } from '@/theme/tokens';

/** Until the shelf is arranged, Home shows what's in use so it is never bare. */
const FALLBACK_COUNT = 6;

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

  const counts = useMemo(() => {
    const c: Record<OwnershipStatus, number> = { owned: 0, wishlist: 0, finished: 0 };
    for (const e of data) c[e.ownershipStatus] += 1;
    return c;
  }, [data]);

  // Your routine's order while a drag is being saved, so the shelf doesn't jump back.
  const [moved, setMoved] = useState<{ version: number; ids: string[] } | null>(null);
  const [dragging, setDragging] = useState(false);
  // Edit mode, like an iPhone home screen: the routine jiggles, products drag at a touch and show −.
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<HomeTab>('routine');
  const scroller = useRef<ScrollViewInstance>(null);
  const insets = useSafeAreaInsets();
  // The tabs stay put while the page scrolls under them; a hairline shows once it has.
  const [scrolled, setScrolled] = useState(false);
  // Switching tabs starts each one from the top, so the tabs stay where your finger is.
  const showTab = (next: HomeTab) => {
    setEditing(false);
    if (next === tab) return;
    scroller.current?.scrollTo({ y: 0, animated: false });
    setScrolled(false);
    setTab(next);
  };
  // Leaving Home ends edit mode, as leaving the home screen does on a phone.
  useFocusEffect(useCallback(() => () => setEditing(false), []));
  const saveRoutine = useSaveShelf();

  const { arranged, products } = useMemo(() => {
    const byId = new Map(data.map((e) => [e.id, e]));
    const toProduct = (e: LibraryEntry, note: string | null): ShelfProduct => ({
      key: e.id,
      uri: e.imageUrl,
      category: e.category,
      name: e.name,
      sub: e.variant,
      note,
      label: describeEntry(e),
      onPress: () => openItem(e.id),
    });
    const placed = (shelf.shelf?.items ?? []).flatMap((ref) => {
      const e = ref.libraryItemId ? byId.get(ref.libraryItemId) : undefined;
      return e ? [toProduct(e, ref.note)] : [];
    });
    if (placed.length) {
      if (moved && moved.version === shelf.shelf?.version) {
        const at = new Map(moved.ids.map((id, i) => [id, i]));
        const kept = placed.filter((p) => at.has(p.key));
        kept.sort((a, b) => (at.get(a.key) ?? 0) - (at.get(b.key) ?? 0));
        if (kept.length) return { arranged: true, products: kept };
      } else {
        return { arranged: true, products: placed };
      }
    }
    const owned = data.filter((e) => e.ownershipStatus === 'owned');
    const using = owned.filter((e) => e.usageStatus === 'using');
    return { arranged: false, products: (using.length ? using : owned).slice(0, FALLBACK_COUNT).map((e) => toProduct(e, null)) };
  }, [data, shelf.shelf, moved]);

  const diary = useMemo(() => diaryGroups(events.data ?? [], new Map(data.map((e) => [e.id, e.name]))), [events.data, data]);

  // Option D: reminders hang as tags on the products they're about; anything not on the
  // shelf (a used-up product to buy again, say) gets a line below it.
  const [sheetId, setSheetId] = useState<string | null>(null);
  const { tagged, below } = useMemo(() => {
    const onShelf = new Map(cards.filter((c) => c.kind !== 'buyAgain').map((c) => [c.itemId, c]));
    const shown = new Set(products.map((p) => p.key));
    const withTags = products.map((p) => {
      const c = onShelf.get(p.key);
      return c
        ? {
            ...p,
            tag: {
              label: c.short,
              strong: c.kind === 'expires',
              onPress: () => setSheetId(c.id),
              accessibilityLabel: `${c.title}. Shows what you can do.`,
            },
          }
        : p;
    });
    return { tagged: withTags, below: cards.filter((c) => !(onShelf.get(c.itemId) === c && shown.has(c.itemId))) };
  }, [cards, products, setSheetId]);
  const taggedCount = tagged.filter((p) => p.tag).length;
  const sheetCard = cards.find((c) => c.id === sheetId) ?? null;
  const ledges = ledgesOf(tagged);
  const editShelf = () =>
    router.push(shelf.shelf ? { pathname: '/shelf', params: { id: shelf.shelf.id } } : '/shelf');

  // Drag a product on the routine to a new spot: the order saves at once, notes stay put.
  const routine = shelf.shelf;
  const saveOrder = (ids: string[]) => {
    if (!routine) return;
    const notes = new Map(routine.items.map((ref) => [ref.libraryItemId, ref.note]));
    setMoved({ version: routine.version, ids });
    saveRoutine.mutate(
      {
        shelf: { id: routine.id, version: routine.version, name: routine.name },
        placements: ids.map((id) => ({ libraryItemId: id, note: notes.get(id) ?? null })),
        name: routine.name,
      },
      { onError: () => setMoved(null) },
    );
    if (!ids.length) setEditing(false);
  };
  const moveOnRoutine = (from: number, to: number) => saveOrder(moveId(products.map((p) => p.key), from, to));
  // − takes a product out of the routine; it stays in Have. Its note on the glass goes with it, so ask first.
  const removeFromRoutine = (key: string) => {
    const product = products.find((p) => p.key === key);
    const rest = products.map((p) => p.key).filter((k) => k !== key);
    if (!product?.note || process.env.EXPO_OS === 'web') return saveOrder(rest);
    Alert.alert(`Take ${product.name} out of your routine?`, 'It stays in Have. Its note on the glass goes.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Take out', style: 'destructive', onPress: () => saveOrder(rest) },
    ]);
  };

  return (
    <View style={styles.page}>
      <View style={[styles.header, { paddingTop: insets.top + space.xl }, scrolled && styles.headerScrolled]}>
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
            ) : data.length ? (
              <IconButton icon="edit" onPress={editShelf} accessibilityLabel="Edit routine" />
            ) : null}
          </View>
        </View>
      </View>
      <Screen
        ref={scroller}
        scrollEnabled={!dragging}
        contentStyle={styles.content}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const past = e.nativeEvent.contentOffset.y > 2;
          if (past !== scrolled) setScrolled(past);
        }}
      >
        {tab === 'diary' ? (
          <Text style={styles.subtitle}>Everything you did, newest first</Text>
        ) : data.length ? (
          <Text style={styles.subtitle}>
            {arranged ? `What you use now · ${products.length} of ${SHELF_CAPACITY}` : 'What you use now'}
          </Text>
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
        ) : data.length === 0 ? (
          <View style={styles.empty}>
            <AppText variant="title">Your routine is empty</AppText>
            <AppText variant="bodySoft">Add the products you use every day. They’ll stand here on the glass, with your notes.</AppText>
            <Button label="Add your first product" onPress={() => router.push('/search')} />
          </View>
        ) : (
          <>
            {editing ? (
              <Text style={styles.editHint}>Drag to rearrange · − takes a product out (it stays in Have)</Text>
            ) : (
              <NeedsSummary onShelf={taggedCount} below={below} />
            )}
            {arranged && routine ? (
              <View accessibilityLabel="Your routine">
                <DraggableShelf
                  products={tagged}
                  onMove={moveOnRoutine}
                  onRemove={removeFromRoutine}
                  editing={editing}
                  onEditingChange={setEditing}
                  onDragChange={setDragging}
                />
              </View>
            ) : (
              <View style={styles.shelves} accessibilityLabel="Using now">
                {ledges.map((ledge, i) => (
                  <ShelfLedge key={i} products={ledge} />
                ))}
              </View>
            )}
            {saveRoutine.isError ? <Notice>{toAppError(saveRoutine.error).message}</Notice> : null}
            {below.length ? (
              <View>
                {below.map((c) => (
                  <NeedsRow key={c.id} card={c} />
                ))}
              </View>
            ) : null}
            {!arranged ? (
              <Pressable onPress={editShelf} accessibilityRole="button" style={({ pressed }) => pressed && styles.pressed}>
                <Text style={styles.hint}>pick what you use every day, then drag them into place →</Text>
              </Pressable>
            ) : null}

            <View style={styles.counts}>
              {OWNERSHIP_STATUSES.map((s) => (
                <Pressable
                  key={s}
                  accessibilityRole="button"
                  accessibilityLabel={`${counts[s]} ${ownershipLabel[s].toLowerCase()}. Opens your products.`}
                  onPress={() => router.navigate({ pathname: '/profile', params: { tab: 'products', view: s } })}
                  style={({ pressed }) => [styles.countBox, pressed && styles.pressed]}
                >
                  <Text style={styles.countNumber}>{counts[s]}</Text>
                  <Text style={styles.countLabel}>{ownershipLabel[s].toLowerCase()}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </Screen>
      <NeedsSheet card={sheetCard} onClose={() => setSheetId(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.ground },
  header: {
    paddingHorizontal: space.xl,
    backgroundColor: colors.ground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    zIndex: 1,
  },
  headerScrolled: { borderColor: colors.rule },
  content: { paddingTop: space.xl },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md, height: 52 },
  action: { height: 52, justifyContent: 'center' },
  tabs: { flexDirection: 'row', alignItems: 'flex-end', gap: 24 },
  tab: { paddingBottom: space.sm, borderBottomWidth: 3, borderColor: 'transparent' },
  tabOn: { borderColor: colors.ink },
  tabLabel: { fontFamily: fonts.extrabold, fontSize: 28, lineHeight: 32, letterSpacing: -0.8, color: '#9A9A97' },
  tabLabelOn: { color: colors.ink },
  done: { height: 40, paddingHorizontal: space.lg, borderRadius: 20, backgroundColor: colors.ink, justifyContent: 'center' },
  doneLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ground },
  editHint: { fontFamily: fonts.regular, fontSize: 13, color: '#626262', marginTop: -space.sm },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, color: '#626262', marginTop: -space.md },
  shelves: { gap: space.lg, marginTop: -space.sm },
  empty: { gap: space.md },
  hint: { fontFamily: fonts.hand, fontSize: 22, color: colors.inkSoft, transform: [{ rotate: '-1.5deg' }] },
  counts: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  countBox: {
    flex: 1,
    minHeight: 60,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.rule,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.sm,
  },
  countNumber: { fontFamily: fonts.semibold, fontSize: 18, color: colors.ink },
  countLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.inkSoft },
  pressed: { opacity: 0.5 },
});
