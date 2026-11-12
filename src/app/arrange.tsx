import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DragList } from '@/components/drag-list';
import { Bottle, ledgesOf, ShelfLedge, type ShelfProduct } from '@/components/shelf';
import { AppText, EmptyState, LoadingState, Notice, Screen } from '@/components/ui';
import { useSetLibraryOrder } from '@/data/mutations';
import { useLibrary } from '@/data/queries';
import { OWNERSHIP_STATUSES, ownershipLabel, type OwnershipStatus } from '@/domain/library';
import { moveId, shelfNote, sortProfile } from '@/domain/profile';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { setProfileSort, useProfilePrefs } from '@/lib/profile-prefs';
import { colors, fonts, radius, space } from '@/theme/tokens';

const ROW_HEIGHT = 64;
const isStatus = (v: unknown): v is OwnershipStatus => typeof v === 'string' && (OWNERSHIP_STATUSES as readonly string[]).includes(v);

/**
 * Arrange one Profile tab: drag products into the order you want; the shelf above shows
 * how it will look. Saving switches the tab to Custom order in both shelf and list view.
 * Screen readers get Move earlier / Move later on every handle.
 */
export default function ArrangeScreen() {
  const params = useLocalSearchParams<{ status?: string }>();
  const status: OwnershipStatus = isStatus(params.status) ? params.status : 'owned';
  const library = useLibrary();
  const prefs = useProfilePrefs();
  const save = useSetLibraryOrder();
  const [dragging, setDragging] = useState(false);

  // Start from what the tab shows now, in its current sort.
  const start = useMemo(
    () => sortProfile((library.data ?? []).filter((e) => e.ownershipStatus === status), prefs.sort[status]),
    [library.data, status, prefs.sort],
  );
  const [order, setOrder] = useState<string[] | null>(null);
  const ids = order ?? start.map((e) => e.id);
  const byId = useMemo(() => new Map(start.map((e) => [e.id, e])), [start]);
  const items = ids.flatMap((id) => {
    const e = byId.get(id);
    return e ? [e] : [];
  });

  const preview = items.map(
    (e): ShelfProduct => ({ key: e.id, uri: e.imageUrl, category: e.category, name: e.name, sub: e.variant, note: shelfNote(e.notes), label: e.name }),
  );

  const onSave = () =>
    save.mutate(
      { status, ids },
      {
        onSuccess: () => {
          setProfileSort(status, 'custom');
          goBack('/profile');
        },
      },
    );

  return (
    <Screen bottomInset scrollEnabled={!dragging} contentStyle={styles.content}>
      <View style={styles.header}>
        <Pressable onPress={() => goBack('/profile')} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
          <Text style={styles.cancelLabel}>Cancel</Text>
        </Pressable>
        <AppText variant="section" accessibilityRole="header">{`Arrange · ${ownershipLabel[status]}`}</AppText>
        <Pressable
          onPress={onSave}
          disabled={save.isPending || !items.length}
          accessibilityRole="button"
          style={({ pressed }) => [styles.save, pressed && styles.pressed, save.isPending && styles.busy]}
        >
          <Text style={styles.saveLabel}>{save.isPending ? 'Saving…' : 'Save'}</Text>
        </Pressable>
      </View>
      <AppText variant="bodySoft">
        Touch and hold a handle, then drag. Saving switches this tab to Custom order in both shelf and list view.
      </AppText>
      {save.isError ? <Notice>{toAppError(save.error).message}</Notice> : null}

      {library.isPending ? (
        <LoadingState />
      ) : !items.length ? (
        <EmptyState title={`Nothing in ${ownershipLabel[status]}`} body="There’s nothing to arrange here yet." />
      ) : (
        <>
          <View style={styles.preview} accessible={false} importantForAccessibility="no-hide-descendants">
            {ledgesOf(preview).map((ledge, i) => (
              <ShelfLedge key={i} products={ledge} />
            ))}
          </View>
          <DragList
            items={items}
            keyOf={(e) => e.id}
            labelOf={(e) => e.name}
            rowHeight={ROW_HEIGHT}
            onMove={(from, to) => {
              if (to < 0 || to >= ids.length) return;
              setOrder(moveId(ids, from, to));
            }}
            onDragChange={setDragging}
            renderRow={(e, i) => (
              <View style={styles.row}>
                <Text style={styles.index}>{i + 1}</Text>
                <View style={styles.thumb}>
                  <Bottle uri={e.imageUrl} category={e.category} name={e.name} scale={0.5} photoHeight={38} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.name} numberOfLines={1}>
                    {e.name}
                  </Text>
                  <Text style={styles.brand} numberOfLines={1}>
                    {e.brand}
                  </Text>
                </View>
              </View>
            )}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.55 },
  busy: { opacity: 0.6 },
  content: { gap: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  cancel: { minHeight: 44, justifyContent: 'center' },
  cancelLabel: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
  save: { minHeight: 40, paddingHorizontal: space.lg, borderRadius: 20, backgroundColor: colors.ink, justifyContent: 'center' },
  saveLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ground },
  preview: { gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: '#FAFAFA' },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: 1, borderColor: colors.rule },
  index: { width: 20, fontFamily: fonts.regular, fontSize: 13, color: colors.inkSoft, textAlign: 'right' },
  thumb: { width: 44, height: 44, borderRadius: 10, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  name: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
  brand: { fontFamily: fonts.regular, fontSize: 12, color: colors.inkSoft },
});
