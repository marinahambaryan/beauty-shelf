import { useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, TextInput, View, type TextInputProps, type ScrollViewInstance, type ViewStyle } from 'react-native';

import { Bottle, ledgesOf, ShelfLedge } from '@/components/shelf';
import { TEXT_GROWS } from '@/components/text';
import {
  AppText,
  Button,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  Notice,
  Row,
  Screen,
  Section,
  TextAction,
  TextField,
  TopBar,
  useRevealFocused,
} from '@/components/ui';
import { SHELF_CAPACITY, type CollectionSummary, type ShelfPlacement } from '@/data/collections';
import type { LibraryEntry } from '@/data/library';
import { useDeleteCollection, useSaveShelf } from '@/data/mutations';
import { useLibrary, useShelf, useShelves } from '@/data/queries';
import { collectionNameSchema } from '@/domain/validation';
import { setCurrentShelf } from '@/lib/current-shelf';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { colors, fonts, radius, space } from '@/theme/tokens';

/** Handwriting on the glass stays short: a word or two, like a label. */
const SHELF_NOTE_MAX = 40;

/**
 * Edit shelf: its name, what stands on it, in which order (drag the handles), and what's
 * written on the glass above each product. Nothing is stored until Save.
 * `/shelf` edits the shelf Home shows, `/shelf?id=…` a given shelf, `/shelf?new=1` a new one.
 */
export default function ShelfEditorScreen() {
  const params = useLocalSearchParams<{ id?: string; new?: string }>();
  const library = useLibrary();
  const shelves = useShelves();
  const current = useShelf();
  const creating = params.new === '1';
  // The routine you started changing, kept until you save or tap Reload. A newer one (from another
  // phone, or from the save or Clear itself) would start the editor afresh: your changes would go
  // without a word, and after Clear the page came back full of products instead of closing.
  const [held, setHeld] = useState<CollectionSummary | null>();

  // Only one routine exists now (D30), so the editor is always "Edit routine".
  const title = 'Edit routine';
  if (library.isPending || shelves.isPending) {
    return (
      <Screen card bottomInset>
        <TopBar onBack={() => goBack()} icon="close" backLabel="Close" title={title} />
        <LoadingState label="Loading your routine" />
      </Screen>
    );
  }
  // Only when there's nothing to show: a refresh that fails mustn't take the changes you're making.
  const error = (library.isLoadingError ? library.error : null) ?? (shelves.isLoadingError ? shelves.error : null);
  if (error) {
    return (
      <Screen card bottomInset>
        <TopBar onBack={() => goBack()} icon="close" backLabel="Close" title={title} />
        <ErrorState
          message={toAppError(error).message}
          onRetry={() => {
            void library.refetch();
            void shelves.refetch();
          }}
        />
      </Screen>
    );
  }
  const found: CollectionSummary | null = creating
    ? null
    : params.id
      ? (shelves.shelves.find((s) => s.id === params.id) ?? null)
      : current.shelf;
  const stored = held === undefined ? found : held;
  // A first save can fail half way: the routine is made but empty, so the next Save fills that one.
  // If it has products they came from another phone: no version is 0, so Save offers Reload.
  const target = stored ?? (found && { ...found, version: found.items.length ? 0 : found.version });
  if (params.id && !stored) {
    return (
      <Screen card bottomInset>
        <TopBar onBack={() => goBack()} icon="close" backLabel="Close" title={title} />
        <EmptyState title="This shelf isn’t here" body="It may have been deleted on another device." />
      </Screen>
    );
  }
  return (
    <Editor
      // Until you change something, a newer version starts the editor fresh from what was stored.
      key={stored ? `${stored.id}:${stored.version}` : 'new'}
      title={title}
      library={library.data ?? []}
      shelf={target ? { id: target.id, version: target.version, name: target.name } : null}
      firstShelf={shelves.shelves.length === 0}
      otherShelves={shelves.shelves.filter((s) => s.id !== target?.id)}
      initial={
        stored ? stored.items.flatMap((i) => (i.libraryItemId ? [{ libraryItemId: i.libraryItemId, note: i.note }] : [])) : null
      }
      onReload={() => {
        void shelves.refetch().then((latest) => {
          if (latest.isSuccess) setHeld(undefined);
        });
      }}
      onHold={() => setHeld(stored)}
    />
  );
}

function Editor({
  title,
  library,
  shelf,
  firstShelf,
  otherShelves,
  initial,
  onReload,
  onHold,
}: {
  title: string;
  library: readonly LibraryEntry[];
  shelf: { id: string; version: number; name: string } | null;
  firstShelf: boolean;
  otherShelves: readonly CollectionSummary[];
  /** null: a shelf that doesn't exist yet. */
  initial: ShelfPlacement[] | null;
  onReload: () => void;
  /** From here on, a newer version waits until Save or Reload. */
  onHold: () => void;
}) {
  const byId = useMemo(() => new Map(library.map((e) => [e.id, e])), [library]);
  const [name, setName] = useState(shelf?.name ?? (firstShelf ? 'My shelf' : ''));
  const [nameError, setNameError] = useState<string>();
  const [placements, setPlacements] = useState<ShelfPlacement[]>(() => {
    if (initial) return initial.filter((p) => byId.has(p.libraryItemId));
    if (!firstShelf) return [];
    // The very first shelf starts from what Home shows until then: what's in use.
    const owned = library.filter((e) => e.ownershipStatus === 'owned' && !e.archivedAt);
    const using = owned.filter((e) => e.usageStatus === 'using');
    return (using.length ? using : owned).slice(0, 6).map((e) => ({ libraryItemId: e.id, note: null }));
  });
  // Full shelf: the product waiting to swap in, until you pick which one it replaces.
  const [swapIn, setSwapIn] = useState<string | null>(null);
  const page = useRef<ScrollViewInstance | null>(null);
  const routineTop = useRef(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = useSaveShelf();
  const remove = useDeleteCollection();

  const cleaned = placements.map((p) => ({ ...p, note: p.note?.trim() || null }));
  const dirty = JSON.stringify(cleaned) !== JSON.stringify(initial ?? []) || name.trim() !== (shelf?.name ?? '');
  // A first routine starts filled in: closing it untouched has nothing to ask about.
  const [start, setStart] = useState({ placements: cleaned, name: name.trim() });
  const changed = JSON.stringify(cleaned) !== JSON.stringify(start.placements) || name.trim() !== start.name;
  useEffect(() => {
    if (changed) onHold();
    // Once, at your first change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changed]);
  // Removed on another phone: with it, every save would fail, and its row isn't here to take off.
  const still = (p: ShelfPlacement) => byId.has(p.libraryItemId);
  if (!placements.every(still)) {
    setPlacements(placements.filter(still));
    setStart({ ...start, placements: start.placements.filter(still) });
  }
  const [leaving, setLeaving] = useState(false);
  const allowLeaving = usePreventRemove(changed && !leaving && !save.isPending && !remove.isPending, ({ repeat }) => {
    const discard = () => {
      setLeaving(true);
      repeat();
    };
    if (process.env.EXPO_OS === 'web') {
      if (globalThis.confirm?.('Discard your changes?')) discard();
      return;
    }
    Alert.alert('Discard your changes?', 'Your routine stays as it was.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: discard },
    ]);
  });
  /** Closes after a save or a delete, without asking. */
  const leave = () => {
    setLeaving(true);
    allowLeaving();
    goBack();
  };
  const full = placements.length >= SHELF_CAPACITY;
  const placedIds = new Set(placements.map((p) => p.libraryItemId));
  // The shelf is what you use now, so you add from Have.
  const rest = library.filter((e) => !placedIds.has(e.id) && e.ownershipStatus === 'owned' && !e.archivedAt);

  const setNote = (i: number, note: string) => setPlacements((ps) => ps.map((p, j) => (j === i ? { ...p, note } : p)));
  const takeOff = (i: number) => setPlacements((ps) => ps.filter((_, j) => j !== i));
  const add = (id: string) => {
    if (full) {
      setSwapIn(id);
      // The question, and the products to pick from, are screens above the one you tapped.
      page.current?.scrollTo({ y: Math.max(0, routineTop.current - space.md), animated: true });
      return;
    }
    setPlacements((ps) => [...ps, { libraryItemId: id, note: null }]);
  };
  const swap = (i: number) => {
    if (!swapIn) return;
    setPlacements((ps) => ps.map((p, j) => (j === i ? { libraryItemId: swapIn, note: null } : p)));
    setSwapIn(null);
  };

  const onSave = () => {
    const parsed = collectionNameSchema.safeParse(name);
    if (!parsed.success) return setNameError(parsed.error.issues[0]?.message);
    setNameError(undefined);
    onHold();
    save.mutate(
      { shelf, placements: cleaned, name: parsed.data },
      {
        onSuccess: ({ id }) => {
          setCurrentShelf(id);
          leave();
        },
      },
    );
  };
  const doDelete = () => {
    if (!shelf) return;
    onHold();
    remove.mutate(shelf.id, {
      onSuccess: () => {
        setCurrentShelf(otherShelves[0]?.id ?? null);
        leave();
      },
    });
  };
  const askDelete = () => {
    if (process.env.EXPO_OS === 'web') return setConfirmDelete(true);
    Alert.alert('Clear your routine?', 'The products stay in Have. Only the routine and its notes go.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: doDelete },
    ]);
  };
  const conflict = save.isError && toAppError(save.error).kind === 'conflict';

  const preview = cleaned.flatMap((p) => {
    const e = byId.get(p.libraryItemId);
    return e ? [{ key: e.id, uri: e.imageUrl, own: e.ownPhoto, category: e.category, name: e.name, sub: e.variant, note: p.note, label: e.name }] : [];
  });
  const ledges = ledgesOf(preview);
  const swapName = swapIn ? byId.get(swapIn)?.name : null;

  return (
    <Screen card bottomInset ref={page}>
      <TopBar
        onBack={() => goBack()}
        icon="close"
        backLabel="Close without saving"
        title={title}
        right={
          <View style={styles.topSave}>
            <TextAction label="Save" onPress={onSave} disabled={!dirty || save.isPending || conflict} />
          </View>
        }
      />

      {/* One routine on Home (D30): the name only matters for an extra shelf made earlier. */}
      {!shelf && !firstShelf ? (
      <TextField
        label="Shelf name"
        autoCorrect={false}
        placeholder="Bathroom, Vanity, Travel…"
        value={name}
        onChangeText={(v) => {
          setName(v);
          setNameError(undefined);
        }}
        error={nameError}
        maxLength={80}
        autoFocus={!shelf && !firstShelf}
      />
      ) : null}

      {ledges.length ? (
        <View style={styles.preview} accessibilityLabel="Preview of your routine">
          {ledges.map((l, i) => (
            <ShelfLedge key={i} products={l} />
          ))}
        </View>
      ) : (
        <EmptyState title="Nothing in your routine" body="Add the products you use every day from Have, below." />
      )}

      {save.isError ? <Notice>{conflict ? 'Your routine changed on another device. Reload to see the latest version. What you changed here won’t be kept.' : toAppError(save.error).message}</Notice> : null}
      {conflict ? <Button label="Reload routine" variant="secondary" onPress={onReload} /> : null}

      <View onLayout={(e) => (routineTop.current = e.nativeEvent.layout.y)}>
      <Section label="In your routine" right={`${placements.length} of ${SHELF_CAPACITY}`}>
        {swapIn ? (
          <View style={styles.swapBar} accessibilityRole="alert">
            <AppText variant="body" style={styles.flex}>{`Your routine is full. Tap the product ${swapName ?? 'it'} should replace.`}</AppText>
            <TextAction label="Cancel" onPress={() => setSwapIn(null)} />
          </View>
        ) : null}
        {/* Notes only: the order is set by dragging on Home's shelf, so there is no reordering here. */}
        <View>
          {placements.map((p, i) => {
            const e = byId.get(p.libraryItemId);
            if (!e) return null;
            return (
              <View key={p.libraryItemId} style={styles.placed}>
                <Thumb entry={e} />
                <View style={styles.flex}>
                  <AppText variant="name" numberOfLines={1}>
                    {e.name}
                  </AppText>
                  <NoteInput
                    value={p.note ?? ''}
                    onChangeText={(v) => setNote(i, v)}
                    placeholder="a word or two"
                    placeholderTextColor={colors.inkMuted}
                    maxLength={SHELF_NOTE_MAX}
                    accessibilityLabel={`Routine note for ${e.name}`}
                    style={[styles.noteInput, webNoOutline]}
                    returnKeyType="done"
                  />
                </View>
                {swapIn ? (
                  <Button label="Replace" accessibilityLabel={`Replace ${e.name}`} variant="secondary" onPress={() => swap(i)} />
                ) : (
                  <IconButton
                    icon="close"
                    size={34}
                    iconSize={16}
                    tone="plain"
                    onPress={() => takeOff(i)}
                    accessibilityLabel={`Remove ${e.name} from your routine`}
                  />
                )}
              </View>
            );
          })}
        </View>
      </Section>
      </View>

      {rest.length ? (
        <Section
          label="Add from Have"
          footer={full ? `Your routine holds ${SHELF_CAPACITY} products. Adding one more swaps it for one already there.` : undefined}
        >
          <View>
            {rest.map((e) => (
              <View key={e.id} style={styles.placed}>
                <Thumb entry={e} />
                <View style={styles.flex}>
                  <AppText variant="name" numberOfLines={1}>
                    {e.name}
                  </AppText>
                  <AppText variant="small" numberOfLines={1}>
                    {e.brand}
                  </AppText>
                </View>
                <IconButton
                  icon="plus"
                  size={36}
                  iconSize={18}
                  tone={swapIn === e.id ? 'ink' : 'tile'}
                  selected={swapIn === e.id}
                  onPress={() => add(e.id)}
                  accessibilityLabel={full ? `Swap ${e.name} into your routine` : `Add ${e.name} to your routine`}
                />
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      <Button label="Save routine" onPress={onSave} loading={save.isPending} disabled={!dirty || conflict} />

      {shelf ? (
        <Section>
          <Row title={remove.isPending ? 'Clearing…' : 'Clear routine'} tone="danger" onPress={remove.isPending ? undefined : askDelete} />
          {remove.isError ? <Notice>{toAppError(remove.error).message}</Notice> : null}
          {confirmDelete ? (
            <View style={styles.confirm} accessibilityRole="alert">
              <AppText variant="section">Clear your routine?</AppText>
              <AppText variant="body">The products stay in Have. Only the routine and its notes go.</AppText>
              <Button label="Clear" variant="danger" onPress={doDelete} loading={remove.isPending} />
              <Button label="Cancel" variant="plain" onPress={() => setConfirmDelete(false)} disabled={remove.isPending} />
            </View>
          ) : null}
        </Section>
      ) : null}
    </Screen>
  );
}

/** The note field: scrolls up above the keyboard when focused, like a TextField. */
function NoteInput(props: TextInputProps) {
  const reveal = useRevealFocused();
  return <TextInput selectionColor={colors.ink} maxFontSizeMultiplier={TEXT_GROWS} {...props} onFocus={() => reveal?.()} />;
}

function Thumb({ entry }: { entry: LibraryEntry }) {
  return (
    <View style={styles.thumb}>
      <Bottle uri={entry.imageUrl} own={entry.ownPhoto} category={entry.category} name={entry.name} scale={0.55} photoHeight={46} />
    </View>
  );
}

const webNoOutline = process.env.EXPO_OS === 'web' ? ({ outlineStyle: 'none' } as unknown as ViewStyle) : null;

const styles = StyleSheet.create({
  // The bar reaches past the page margin for round icon buttons; words end at the margin.
  topSave: { marginRight: space.md },
  flex: { flex: 1, gap: 2 },
  preview: { gap: space.md },
  placed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderColor: colors.rule,
  },
  thumb: {
    width: 52,
    height: 60,
    borderRadius: radius.md,
    backgroundColor: colors.tile,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteInput: { fontFamily: fonts.hand, fontSize: 22, color: colors.ink, paddingVertical: 2, minHeight: 32 },
  swapBar: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: colors.tile },
  confirm: { gap: space.md, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.dangerWash },
});
