import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AddButton, AddSheet } from '@/components/add-sheet';
import { Icon, STATUS_ICON, type IconName } from '@/components/icons';
import { openItem } from '@/components/ProductRow';
import { ProfileMenu } from '@/components/profile-menu';
import { Bottle, ledgesOf, ShelfLedge, type ShelfProduct } from '@/components/shelf';
import { EmptyWords, PillButton } from '@/components/empty-shelf';
import { ErrorState, LoadingState, Screen } from '@/components/ui';
import type { LibraryEntry } from '@/data/library';
import { useLibrary, useProfile, useRecentEvents, useShelf } from '@/data/queries';
import { OWNERSHIP_STATUSES, ownershipLabel, type OwnershipStatus } from '@/domain/library';
import { hasNewSince } from '@/domain/events';
import { isIn } from '@/domain/places';
import { listLine, PROFILE_SORTS, profileSortHint, profileSortLabel, shelfNote, sortProfile } from '@/domain/profile';
import { useAuth } from '@/lib/auth';
import { useDiarySeen } from '@/lib/diary-seen';
import { toAppError } from '@/lib/errors';
import { setProfileSort, setProfileView, useProfilePrefs, type ProfileView } from '@/lib/profile-prefs';
import { colors, fonts, space, text } from '@/theme/tokens';

const ROW_HEIGHT = 72;
/** Profile reads like the wireframe: Used · Have · Want. */
const TAB_ORDER: readonly OwnershipStatus[] = ['finished', 'owned', 'wishlist'];
/** The wireframe's greys for this section. */
const isStatus = (v: unknown): v is OwnershipStatus => typeof v === 'string' && (OWNERSHIP_STATUSES as readonly string[]).includes(v);

/**
 * Each tab's empty state (D65, canvas EmptyIcon): the tab's icon, big, then a title, one line
 * and one button. Empties has no button: finishing a product is what fills it.
 */
const EMPTY: Record<OwnershipStatus, { title: string; body: string; action: { label: string } | null }> = {
  finished: { title: 'No empties yet', body: 'Finish a product and it lands here, with how long it lasted.', action: null },
  owned: {
    title: 'Nothing in Have yet',
    body: 'What you own lives here. Add one and it can go on your shelf.',
    action: { label: 'Add a product' },
  },
  wishlist: {
    title: 'Nothing in Want yet',
    body: 'Save products you’d like to try, and buy-agains from Empties.',
    action: { label: 'Find products' },
  },
};

const describeEntry = (e: LibraryEntry) => [e.brand, e.name, e.variant].filter(Boolean).join(', ');

/**
 * Your profile: everything in your library, split into Want · Have · Empties. Each tab
 * shows as a shelf (with your notes on the glass) or a list, sorted your way. Your own
 * routine order is set on Home.
 */
export default function ProfileScreen() {
  const params = useLocalSearchParams<{ view?: string }>();
  const { session } = useAuth();
  const profile = useProfile();
  const library = useLibrary();
  const prefs = useProfilePrefs();
  const shelf = useShelf();
  const [status, setStatus] = useState<OwnershipStatus>(isStatus(params.view) ? params.view : 'owned');
  const [sortOpen, setSortOpen] = useState(false);

  // Home's counts link here with ?view=owned etc.; follow it whenever it changes.
  const [seen, setSeen] = useState(params.view);
  if (params.view !== seen) {
    setSeen(params.view);
    if (isStatus(params.view)) setStatus(params.view);
  }

  const sort = prefs.sort[status];
  // Your public review name, else the name you gave when signing up (private), else your email's first part.
  const signUpName = typeof session?.user.user_metadata?.name === 'string' ? session.user.user_metadata.name.trim() : '';
  const name = profile.data?.displayName?.trim() || signUpName || session?.user.email?.split('@')[0] || 'You';
  // Empties · Have · Want hold what isn't archived; archived products have their own list (D37).
  const data = useMemo(() => (library.data ?? []).filter((e) => !e.archivedAt), [library.data]);
  const archivedCount = useMemo(() => (library.data ?? []).filter((e) => e.archivedAt).length, [library.data]);
  // A product shows on every tab it's in (D42): have one, on your list, used up before.
  const counts = useMemo(() => {
    const c: Record<OwnershipStatus, number> = { wishlist: 0, owned: 0, finished: 0 };
    for (const e of data) for (const t of TAB_ORDER) if (isIn(e, t)) c[t] += 1;
    return c;
  }, [data]);
  const items = useMemo(() => sortProfile(data.filter((e) => isIn(e, status)), sort), [data, status, sort]);

  const shelfProducts = useMemo(
    () =>
      items.map(
        (e): ShelfProduct => ({
          key: e.id,
          uri: e.imageUrl,
          own: e.ownPhoto,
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

  // Products in your routine (the shelf on Home) say so here.
  const inRoutine = useMemo(() => new Set((shelf.shelf?.items ?? []).map((r) => r.libraryItemId)), [shelf.shelf]);

  const events = useRecentEvents();
  const diarySeen = useDiarySeen();
  const diaryNew = hasNewSince(events.data?.[0]?.at, diarySeen);
  const [menuOpen, setMenuOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const emptyAction = EMPTY[status].action;

  return (
    <View style={styles.flex}>
    <Screen contentStyle={styles.content}>
      <View style={styles.header}>
        {/* Tapping your picture or name opens Settings, as on most phones' profile pages. */}
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel={`${name}. Settings`}
          accessibilityHint="Opens your account and the app settings"
          style={({ pressed }) => [styles.headerLeft, pressed && styles.pressed]}
        >
          <View style={styles.avatar} accessible={false}>
            <Text style={styles.avatarText}>{name.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.meta}>{data.length ? `${data.length} ${data.length === 1 ? 'product' : 'products'}` : 'No products yet'}</Text>
          </View>
        </Pressable>
        {/* One menu: Diary, Archived, Settings (D61); a dot while the Diary has something new (D60). */}
        <Pressable
          onPress={() => setMenuOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={diaryNew ? 'Menu, something new in your Diary' : 'Menu'}
          style={({ pressed }) => [styles.diary, pressed && styles.pressed]}
        >
          <Icon name="menu" size={22} strokeWidth={1.9} />
          {diaryNew ? <View style={styles.dot} /> : null}
        </Pressable>
      </View>
      <ProfileMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        diaryNew={diaryNew ? (diarySeen ? (events.data ?? []).filter((e) => e.at > diarySeen).length : null) : 0}
        archivedCount={archivedCount}
      />

      <View style={styles.tabs} accessibilityRole="tablist">
        {TAB_ORDER.map((s) => {
          const on = s === status;
          return (
            <Pressable
              key={s}
              onPress={() => {
                setStatus(s);
                setSortOpen(false);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${ownershipLabel[s]}, ${counts[s]}`}
              style={[styles.tab, on && styles.tabOn]}
            >
              <View style={styles.tabInner}>
                <Icon name={STATUS_ICON[s]} size={18} color={on ? colors.ink : colors.inkSoft} strokeWidth={on ? 2 : 1.8} />
                <Text style={[styles.tabLabel, on && styles.tabLabelOn]}>
                  {ownershipLabel[s]} <Text style={[styles.tabCount, on && styles.tabCountOn]}>{counts[s]}</Text>
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {items.length ? (
        <View style={styles.toolbarWrap}>
        <View style={styles.toolbar}>
          <View style={styles.toolbarLeft}>
            <Pressable
              onPress={() => setSortOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={`Sort: ${profileSortLabel[sort]}`}
              accessibilityState={{ expanded: sortOpen }}
              style={({ pressed }) => [styles.sortButton, sortOpen && styles.sortButtonOpen, pressed && styles.pressed]}
            >
              <Icon name="sort" size={16} strokeWidth={1.75} />
              <Text style={styles.sortLabel}>{profileSortLabel[sort]}</Text>
              <View style={sortOpen ? styles.flip : null}>
                <Icon name="chevronDown" size={14} strokeWidth={2} />
              </View>
            </Pressable>
          </View>
          <View style={styles.viewToggle} accessibilityRole="radiogroup" accessibilityLabel="View">
            <ViewButton view="list" icon="list" label="List view" current={prefs.view} />
            <ViewButton view="shelf" icon="shelf" label="Shelf view" current={prefs.view} />
          </View>
        </View>
        {sortOpen ? (
          <>
            {/* A tap anywhere outside the menu closes it. */}
            <Pressable onPress={() => setSortOpen(false)} accessible={false} style={styles.dismiss} />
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
                    {on ? <Icon name="check" size={16} strokeWidth={2.2} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
        </View>
      ) : null}


      {library.isPending ? (
        <LoadingState label="Loading your products" />
      ) : library.isError ? (
        <ErrorState message={toAppError(library.error).message} onRetry={() => library.refetch()} />
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon} accessible={false}>
            <Icon name={STATUS_ICON[status]} size={52} strokeWidth={1.5} />
          </View>
          <EmptyWords
            center
            title={EMPTY[status].title}
            body={EMPTY[status].body}
            action={emptyAction ? <PillButton label={emptyAction.label} onPress={() => router.navigate('/search')} /> : undefined}
          />
        </View>
      ) : prefs.view === 'shelf' ? (
        <View style={styles.shelves} accessibilityLabel={`${ownershipLabel[status]}, shelf view`}>
          {ledgesOf(shelfProducts).map((ledge, i) => (
            <ShelfLedge key={i} products={ledge} />
          ))}
        </View>
      ) : (
        <View>
          {items.map((e) => (
            <ListRow key={e.id} entry={e} tab={status} inRoutine={inRoutine.has(e.id)} />
          ))}
        </View>
      )}
    </Screen>
    {/* + in the bottom-right corner, above the tab bar: photo, link or by hand (D69). */}
    <AddButton onPress={() => setAddOpen(true)} />
    <AddSheet visible={addOpen} onClose={() => setAddOpen(false)} />
    </View>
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
      <Icon name={icon} size={18} strokeWidth={1.75} color={on ? colors.ground : colors.ink} />
    </Pressable>
  );
}

function ListRow({ entry, tab, inRoutine }: { entry: LibraryEntry; tab: OwnershipStatus; inRoutine: boolean }) {
  const line = listLine(entry, new Date(), tab);
  return (
    <Pressable
      onPress={() => openItem(entry.id)}
      accessibilityRole="button"
      accessibilityLabel={[describeEntry(entry), inRoutine ? 'In your routine' : null, line.text].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.thumb} accessible={false} importantForAccessibility="no-hide-descendants">
        <Bottle uri={entry.imageUrl} own={entry.ownPhoto} category={entry.category} name={entry.name} scale={0.55} photoHeight={42} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.brand} numberOfLines={1}>
          {entry.brand}
        </Text>
        <View style={styles.nameRow}>
          <Text style={[styles.product, styles.flexShrink]} numberOfLines={1}>
            {entry.name}
          </Text>
          {inRoutine ? (
            <View style={styles.routineBadge}>
              <Text style={styles.routineLabel}>In routine</Text>
            </View>
          ) : null}
        </View>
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
  empty: { gap: space.lg, paddingTop: space.xxxl, alignItems: 'center' },
  emptyIcon: { width: 112, height: 112, borderRadius: 56, backgroundColor: colors.wash, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  pressed: { opacity: 0.55 },
  // Room under the last row for the + button (D69).
  content: { gap: space.lg, paddingBottom: 200 },
  // Header: 52 pt avatar, name 20 semibold, a soft 13 pt line, the menu button at the right (D61).
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.xs },
  headerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.tile,
    borderWidth: 1,
    borderColor: colors.ledge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...text.subheading, color: colors.ink },
  name: { ...text.subheading, color: colors.ink },
  meta: { ...text.caption, color: colors.inkSoft },
  diary: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.wash, alignItems: 'center', justifyContent: 'center' },
  dot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.ink,
    borderWidth: 2,
    borderColor: colors.wash,
  },
  // Tabs: full width, one hairline under all three, a 2 pt line under the current one.
  tabs: {
    flexDirection: 'row',
    marginHorizontal: -space.xl,
    paddingHorizontal: space.md,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  tab: { flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderColor: 'transparent', marginBottom: -1 },
  tabOn: { borderColor: colors.ink },
  tabInner: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
  tabLabel: { ...text.body, color: colors.inkSoft },
  tabLabelOn: { fontFamily: fonts.semibold, color: colors.ink },
  tabCount: { ...text.small, color: colors.inkSoft },
  tabCountOn: { fontFamily: fonts.medium, color: colors.ink },
  // Toolbar: sort and Arrange at the left, the list / shelf switch at the right.
  // The sort menu floats over the content below, so the toolbar sits above it.
  toolbarWrap: { zIndex: 10, marginTop: -6 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    marginLeft: -space.sm,
    marginRight: -space.xs,
  },
  toolbarLeft: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 },
  sortButton: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.sm, borderRadius: 999 },
  sortButtonOpen: { backgroundColor: colors.tile, paddingHorizontal: 10 },
  sortLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  flip: { transform: [{ rotate: '180deg' }] },
  viewToggle: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  viewButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  viewButtonOn: { backgroundColor: colors.ink },
  // Sort menu: a 250 pt card just under the sort button, over whatever is below.
  dismiss: { position: 'absolute', top: -2000, left: -100, right: -100, height: 6000 },
  menu: {
    position: 'absolute',
    top: 48,
    left: 0,
    width: 250,
    padding: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.ground,
    boxShadow: '0 16px 40px rgba(0, 0, 0, 0.16)',
  },
  menuItem: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, borderRadius: 10 },
  menuItemOn: { backgroundColor: colors.tile },
  menuLabel: { ...text.body, color: colors.ink },
  menuHint: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 14, color: colors.inkSoft },
  shelves: { gap: space.lg },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flexShrink: { flexShrink: 1 },
  routineBadge: { height: 20, paddingHorizontal: 7, borderRadius: 10, backgroundColor: colors.ink, justifyContent: 'center' },
  routineLabel: { fontFamily: fonts.semibold, fontSize: 10, letterSpacing: 0.2, color: colors.ground },
  row: { minHeight: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: 1, borderColor: colors.rule },
  thumb: { width: 48, height: 48, borderRadius: 10, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  brand: { ...text.small, color: colors.inkSoft },
  product: { ...text.label, color: colors.ink },
  line: { ...text.small, color: colors.inkSoft },
  lineWarn: { fontFamily: fonts.semibold, color: colors.ink },
});
