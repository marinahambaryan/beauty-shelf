import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DragList } from '@/components/drag-list';
import { Icon, type IconName } from '@/components/icons';
import { openItem } from '@/components/ProductRow';
import { Bottle, ledgesOf, ShelfLedge, type ShelfProduct } from '@/components/shelf';
import { AppText, Button, EmptyState, ErrorState, IconButton, LoadingState, Notice, Screen, TextAction, UnderlineTabs } from '@/components/ui';
import type { LibraryEntry } from '@/data/library';
import { useSetLibraryOrder } from '@/data/mutations';
import { useLibrary, useProfile } from '@/data/queries';
import { OWNERSHIP_STATUSES, ownershipLabel, type OwnershipStatus } from '@/domain/library';
import { listLine, moveId, PROFILE_SORTS, profileSortHint, profileSortLabel, shelfNote, sortProfile } from '@/domain/profile';
import { useAuth } from '@/lib/auth';
import { toAppError } from '@/lib/errors';
import { setProfileSort, setProfileView, useProfilePrefs, type ProfileView } from '@/lib/profile-prefs';
import { colors, fonts, radius, space } from '@/theme/tokens';

const ROW_HEIGHT = 72;
const isStatus = (v: unknown): v is OwnershipStatus => typeof v === 'string' && (OWNERSHIP_STATUSES as readonly string[]).includes(v);

const EMPTY: Record<OwnershipStatus, { title: string; body: string }> = {
  wishlist: { title: 'Nothing in Want yet', body: 'Products you’d like to try live here. Find them in Search.' },
  owned: { title: 'Nothing in Have yet', body: 'Add what you own from Search, and it stands here.' },
  finished: { title: 'Nothing used up yet', body: 'When you finish something, mark it Used up. It moves here with your notes and rating.' },
};

const describeEntry = (e: LibraryEntry) => [e.brand, e.name, e.variant].filter(Boolean).join(', ');

/**
 * Your profile: everything in your library, split into Want · Have · Used up. Each tab
 * shows as a shelf (with your notes on the glass) or a list, sorted your way. Your own
 * order is set by dragging in the list, or with Arrange.
 */
export default function ProfileScreen() {
  const params = useLocalSearchParams<{ view?: string }>();
  const { session } = useAuth();
  const profile = useProfile();
  const library = useLibrary();
  const prefs = useProfilePrefs();
  const saveOrder = useSetLibraryOrder();
  const [status, setStatus] = useState<OwnershipStatus>(isStatus(params.view) ? params.view : 'owned');
  const [sortOpen, setSortOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  // Home's counts link here with ?view=owned etc.; follow it whenever it changes.
  const [seen, setSeen] = useState(params.view);
  if (params.view !== seen) {
    setSeen(params.view);
    if (isStatus(params.view)) setStatus(params.view);
  }

  const sort = prefs.sort[status];
  const name = profile.data?.displayName?.trim() || session?.user.email?.split('@')[0] || 'You';
  const data = useMemo(() => library.data ?? [], [library.data]);
  const counts = useMemo(() => {
    const c: Record<OwnershipStatus, number> = { wishlist: 0, owned: 0, finished: 0 };
    for (const e of data) c[e.ownershipStatus] += 1;
    return c;
  }, [data]);
  const items = useMemo(() => sortProfile(data.filter((e) => e.ownershipStatus === status), sort), [data, status, sort]);

  const shelfProducts = useMemo(
    () =>
      items.map(
        (e): ShelfProduct => ({
          key: e.id,
          uri: e.imageUrl,
          category: e.category,
          name: e.name,
          sub: e.variant,
          note: shelfNote(e.notes),
          label: describeEntry(e),
          onPress: () => openItem(e.id),
        }),
      ),
    [items],
  );

  // Dragging in the list saves your own order, and switches this tab to it.
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    saveOrder.mutate({ status, ids: moveId(items.map((e) => e.id), from, to) });
    if (sort !== 'custom') setProfileSort(status, 'custom');
  };

  return (
    <Screen contentStyle={styles.content} scrollEnabled={!dragging}>
      <View style={styles.header}>
        <View style={styles.avatar} accessible={false}>
          <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={styles.flex}>
          <AppText variant="title" style={styles.name} numberOfLines={1} accessibilityRole="header">
            {name}
          </AppText>
          <AppText variant="bodySoft">{`${data.length} ${data.length === 1 ? 'product' : 'products'}`}</AppText>
        </View>
        <IconButton icon="sliders" tone="plain" onPress={() => router.push('/settings')} accessibilityLabel="Settings" />
      </View>

      <UnderlineTabs
        options={OWNERSHIP_STATUSES.map((s) => ({ value: s, label: `${ownershipLabel[s]} ${counts[s]}` }))}
        value={status}
        onChange={(s) => {
          setStatus(s);
          setSortOpen(false);
        }}
      />

      {data.length ? (
        <View style={styles.toolbar}>
          <View style={styles.toolbarLeft}>
            <Pressable
              onPress={() => setSortOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={`Sort: ${profileSortLabel[sort]}`}
              accessibilityState={{ expanded: sortOpen }}
              style={({ pressed }) => [styles.sortButton, sortOpen && styles.sortButtonOpen, pressed && styles.pressed]}
            >
              <Icon name="sort" size={16} strokeWidth={1.9} />
              <Text style={styles.sortLabel}>{profileSortLabel[sort]}</Text>
              <View style={sortOpen ? styles.flip : null}>
                <Icon name="chevronDown" size={14} strokeWidth={2.2} />
              </View>
            </Pressable>
            {items.length > 1 ? (
              <TextAction label="Arrange" onPress={() => router.push({ pathname: '/arrange', params: { status } })} />
            ) : null}
          </View>
          <View style={styles.viewToggle} accessibilityRole="radiogroup" accessibilityLabel="View">
            <ViewButton view="list" icon="list" label="List view" current={prefs.view} />
            <ViewButton view="shelf" icon="shelf" label="Shelf view" current={prefs.view} />
          </View>
        </View>
      ) : null}

      {sortOpen ? (
        <View style={styles.menu} accessibilityRole="menu" accessibilityLabel="Sort">
          {PROFILE_SORTS.map((s) => {
            const on = s === sort;
            return (
              <Pressable
                key={s}
                onPress={() => {
                  setProfileSort(status, s);
                  setSortOpen(false);
                }}
                accessibilityRole="menuitem"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [styles.menuItem, on && styles.menuItemOn, pressed && styles.pressed]}
              >
                <View style={styles.flex}>
                  <Text style={styles.menuLabel}>{profileSortLabel[s]}</Text>
                  {profileSortHint[s] ? <Text style={styles.menuHint}>{profileSortHint[s]}</Text> : null}
                </View>
                {on ? <Icon name="check" size={16} strokeWidth={2.4} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {saveOrder.isError ? <Notice>{toAppError(saveOrder.error).message}</Notice> : null}

      {library.isPending ? (
        <LoadingState label="Loading your products" />
      ) : library.isError ? (
        <ErrorState message={toAppError(library.error).message} onRetry={() => library.refetch()} />
      ) : data.length === 0 ? (
        <EmptyState
          title="Your library is empty"
          body="Everything you want, have and use up lives here."
          action={<Button label="Find products" onPress={() => router.navigate('/search')} />}
        />
      ) : items.length === 0 ? (
        <EmptyState title={EMPTY[status].title} body={EMPTY[status].body} />
      ) : prefs.view === 'shelf' ? (
        <View style={styles.shelves} accessibilityLabel={`${ownershipLabel[status]}, shelf view`}>
          {ledgesOf(shelfProducts).map((ledge, i) => (
            <ShelfLedge key={i} products={ledge} />
          ))}
        </View>
      ) : (
        <DragList
          items={items}
          keyOf={(e) => e.id}
          labelOf={(e) => e.name}
          rowHeight={ROW_HEIGHT}
          onMove={move}
          onDragChange={setDragging}
          renderRow={(e) => <ListRow entry={e} />}
        />
      )}
    </Screen>
  );
}

function ViewButton({ view, icon, label, current }: { view: ProfileView; icon: IconName; label: string; current: ProfileView }) {
  const on = view === current;
  return (
    <Pressable
      onPress={() => setProfileView(view)}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      style={({ pressed }) => [styles.viewButton, on && styles.viewButtonOn, pressed && styles.pressed]}
    >
      <Icon name={icon} size={18} strokeWidth={1.9} color={on ? colors.ground : colors.ink} />
    </Pressable>
  );
}

function ListRow({ entry }: { entry: LibraryEntry }) {
  const line = listLine(entry);
  return (
    <Pressable
      onPress={() => openItem(entry.id)}
      accessibilityRole="button"
      accessibilityLabel={[describeEntry(entry), line.text].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.thumb} accessible={false} importantForAccessibility="no-hide-descendants">
        <Bottle uri={entry.imageUrl} category={entry.category} name={entry.name} scale={0.55} photoHeight={42} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.brand} numberOfLines={1}>
          {entry.brand}
        </Text>
        <Text style={styles.product} numberOfLines={1}>
          {entry.name}
        </Text>
        {line.text ? (
          <Text style={[styles.line, line.warn && styles.lineWarn]} numberOfLines={1}>
            {line.text}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.55 },
  content: { gap: space.lg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#F2C3A2', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.medium, fontSize: 22, color: colors.ink },
  name: { fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, marginTop: -space.sm },
  toolbarLeft: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexShrink: 1 },
  sortButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.sm, borderRadius: 22 },
  sortButtonOpen: { backgroundColor: colors.tile },
  sortLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  flip: { transform: [{ rotate: '180deg' }] },
  viewToggle: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 26, borderWidth: 1, borderColor: colors.rule },
  viewButton: { width: 44, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  viewButtonOn: { backgroundColor: colors.ink },
  menu: {
    marginTop: -space.sm,
    padding: 6,
    borderRadius: radius.lg,
    backgroundColor: colors.ground,
    boxShadow: '0 10px 30px rgba(0, 0, 0, 0.14), 0 1px 3px rgba(0, 0, 0, 0.08)',
  },
  menuItem: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, borderRadius: 10 },
  menuItemOn: { backgroundColor: colors.tile },
  menuLabel: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
  menuHint: { fontFamily: fonts.regular, fontSize: 12, color: colors.inkSoft },
  shelves: { gap: space.lg },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: 1, borderColor: colors.rule },
  thumb: { width: 48, height: 48, borderRadius: 10, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  brand: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.inkSoft },
  product: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  line: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.inkSoft },
  lineWarn: { fontFamily: fonts.semibold, color: colors.ink },
});
