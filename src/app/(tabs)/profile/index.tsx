import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { ActionToast, type ToastButton } from '@/components/action-toast';
import { AddButton, AddSheet } from '@/components/add-sheet';
import { Icon, STATUS_ICON, type IconName } from '@/components/icons';
import { openItem } from '@/components/ProductRow';
import { ProfileMenu } from '@/components/profile-menu';
import { Bottle, ledgesOf, ShelfLedge, type ShelfProduct } from '@/components/shelf';
import { EmptyWords, PillButton } from '@/components/empty-shelf';
import { SwipeRow } from '@/components/swipe-row';
import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { Text, TEXT_GROWS_LITTLE } from '@/components/text';
import type { ShelfSpot } from '@/data/collections';
import type { LibraryEntry } from '@/data/library';
import { undoneMessage, useDeleteItem, useShelfSpots, useUndoLeftHave, useUpdateItem } from '@/data/mutations';
import { useLibrary, useProfile, useRecentEvents, useShelf } from '@/data/queries';
import { OWNERSHIP_STATUSES, ownershipLabel, type ItemPatch, type OwnershipStatus } from '@/domain/library';
import { initialOf } from '@/domain/initial';
import { hasNewSince } from '@/domain/events';
import { isIn, onYourList, removeBody } from '@/domain/places';
import { anotherOnePatch, swipeActions, swipeDone, swipePatch, type SwipeAction, type SwipeKey } from '@/domain/swipe';
import { listLine, PROFILE_SORTS, profileSortHint, profileSortLabel, shelfNote, sortProfile } from '@/domain/profile';
import { useAndroidBack } from '@/lib/use-android-back';
import { useAuth } from '@/lib/auth';
import { useDiarySeen } from '@/lib/diary-seen';
import { toAppError } from '@/lib/errors';
import { setProfileSort, setProfileView, useProfilePrefs, type ProfileView } from '@/lib/profile-prefs';
import { markSwipeHintSeen, useSwipeHintSeen } from '@/lib/swipe-hint';
import { useToast } from '@/lib/toast';
import { useMore } from '@/lib/use-more';
import { useToday } from '@/lib/use-today';
import { whichShade } from '@/domain/attention';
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
  finished: { title: 'No empties yet', body: 'Finish a product and it lands here, with the day you used it up.', action: null },
  owned: {
    title: 'Nothing in Have yet',
    body: 'What you own lives here. Add one and it can go in your routine.',
    action: { label: 'Add a product' },
  },
  wishlist: {
    title: 'Nothing in Want yet',
    body: 'Save products you’d like to try, or to buy again.',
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
  useToday();
  const [status, setStatus] = useState<OwnershipStatus>(isStatus(params.view) ? params.view : 'owned');
  const [sortOpen, setSortOpen] = useState(false);
  useAndroidBack(sortOpen, () => setSortOpen(false));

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
  // Until your products have loaded there's nothing to count: no "No products yet", no zeros.
  const loaded = library.data !== undefined;
  const archivedCount = useMemo(() => (library.data ?? []).filter((e) => e.archivedAt).length, [library.data]);
  // A product shows on every tab it's in (D42): have one, on your list, used up before.
  const counts = useMemo(() => {
    const c: Record<OwnershipStatus, number> = { wishlist: 0, owned: 0, finished: 0 };
    for (const e of data) for (const t of TAB_ORDER) if (isIn(e, t)) c[t] += 1;
    return c;
  }, [data]);
  const items = useMemo(() => sortProfile(data.filter((e) => isIn(e, status)), sort, status), [data, status, sort]);
  const more = useMore(`${status}:${sort}:${prefs.view}`, items.length);
  const drawn = useMemo(() => items.slice(0, more.count), [items, more.count]);

  const shelfProducts = useMemo(
    () =>
      drawn.map(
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
    [drawn],
  );

  // Products in your routine (the shelf on Home) say so here.
  const inRoutine = useMemo(() => new Set((shelf.shelf?.items ?? []).map((r) => r.libraryItemId)), [shelf.shelf]);

  const events = useRecentEvents();
  const diarySeen = useDiarySeen();
  const diaryNew = hasNewSince(events.data?.[0]?.at, diarySeen);
  const [menuOpen, setMenuOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const message = useToast();
  const emptyAction = EMPTY[status].action;

  // Swipe a row left for its actions (D110); one row open at a time.
  const swipe = useSwipeActions(data);
  const hintSeen = useSwipeHintSeen();
  const showList = !library.isPending && !library.isLoadingError && items.length > 0 && prefs.view === 'list';
  const first = items[0];
  const peekFirst = showList && !hintSeen && first !== undefined && swipeActions(first, status).length > 0;
  useEffect(() => {
    if (!peekFirst) return;
    const t = setTimeout(markSwipeHintSeen, 2500);
    return () => clearTimeout(t);
  }, [peekFirst]);

  return (
    <View style={styles.flex}>
    <Screen contentStyle={styles.content} onScroll={more.onScroll} onContentSizeChange={more.onContentSizeChange}>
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
            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.avatarText}>{initialOf(name)}</Text>
          </View>
          <View style={styles.flex}>
            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.meta}>{!loaded ? ' ' : data.length ? `${data.length} ${data.length === 1 ? 'product' : 'products'}` : 'No products yet'}</Text>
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
              accessibilityLabel={loaded ? `${ownershipLabel[s]}, ${counts[s]}` : ownershipLabel[s]}
              style={[styles.tab, on && styles.tabOn]}
            >
              <View style={styles.tabInner}>
                <Icon name={STATUS_ICON[s]} size={18} color={on ? colors.ink : colors.inkSoft} strokeWidth={on ? 2 : 1.8} />
                <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.tabLabel, on && styles.tabLabelOn]}>
                  {ownershipLabel[s]} <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.tabCount, on && styles.tabCountOn]}>{loaded ? counts[s] : ''}</Text>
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
              <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.sortLabel}>{profileSortLabel[sort]}</Text>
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
              {PROFILE_SORTS[status].map((s) => {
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
      ) : library.isLoadingError ? (
        <ErrorState message={toAppError(library.error).message} onRetry={() => library.refetch()} />
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon} accessible={false}>
            <Icon name={STATUS_ICON[status]} size={52} strokeWidth={1.5} />
          </View>
          <EmptyWords
            center
            // "Yet" is for a new shelf; after you finish or give away the last one it's empty for now.
            title={status === 'owned' && data.length ? 'Nothing in Have right now' : EMPTY[status].title}
            body={EMPTY[status].body}
            action={emptyAction ? <PillButton label={emptyAction.label} onPress={() => (status === 'owned' ? setAddOpen(true) : router.navigate('/search'))} /> : undefined}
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
          {drawn.map((e, i) => {
            const actions = swipeActions(e, status);
            return (
              <SwipeRow
                key={e.id}
                actions={actions}
                open={swipe.openId === e.id}
                onOpenChange={(open) => swipe.setOpenId(open ? e.id : null)}
                onAction={(key) => swipe.run(e, key)}
                peek={peekFirst && i === 0}
              >
                <ListRow entry={e} tab={status} inRoutine={inRoutine.has(e.id)} rated={sort === 'rating'} actions={actions} onAction={(key) => swipe.run(e, key)} saving={swipe.saving.has(e.id)} />
              </SwipeRow>
            );
          })}
        </View>
      )}
    </Screen>
    {/* + in the bottom-right corner, above the tab bar: photo, link or by hand (D69). */}
    {/* Out of the way while a message shows: both are black, and it stuck out behind the message. */}
    {swipe.toast || message ? null : <AddButton onPress={() => setAddOpen(true)} />}
    <AddSheet visible={addOpen} onClose={() => setAddOpen(false)} to={status} />
    {swipe.toast ? (
      <ActionToast
        key={swipe.toast.key}
        message={swipe.toast.message}
        undo={swipe.toast.undo}
        buttons={swipe.toast.buttons}
        busy={swipe.busy}
        onDismiss={swipe.dismiss}
      />
    ) : null}
    </View>
  );
}

type Toast = { key: number; message: string; undo?: () => void; buttons?: ToastButton[] };

/**
 * What the swipe actions do (D110), and the message after each. "Used up" offers Undo, and
 * "Buy again" and "I have another one"; once one is tapped Undo goes, since the change has
 * moved on. Each save uses the version the last one returned.
 */
function useSwipeActions(products: readonly LibraryEntry[]) {
  const update = useUpdateItem();
  const remove = useDeleteItem();
  const undo = useUndoLeftHave();
  const spotsOf = useShelfSpots();
  const [openId, setOpenId] = useState<string | null>(null);
  // Rows whose swipe is being saved: on a slow connection the row just closed, as if nothing happened.
  const [saving, setSaving] = useState<ReadonlySet<string>>(new Set());
  const whileSaving = (id: string, work: Promise<unknown>) => {
    setSaving((now) => new Set(now).add(id));
    void work.finally(() => setSaving((now) => new Set([...now].filter((x) => x !== id))));
  };
  const [toast, setToast] = useState<Toast | null>(null);
  const show = (t: Omit<Toast, 'key'>) => setToast({ ...t, key: Date.now() });
  const failed = (e: unknown) => show({ message: toAppError(e).message });
  const save = (id: string, version: number, patch: ItemPatch) => update.mutateAsync({ id, version, patch });

  const afterUsedUp = (entry: LibraryEntry, version: number, spots: ShelfSpot[], did: { want?: boolean; another?: boolean } = {}) => {
    const buttons: ToastButton[] = [];
    if (!did.want && !did.another && !onYourList(entry)) {
      buttons.push({
        label: 'Buy again',
        onPress: () => save(entry.id, version, { on_list: true }).then((v) => afterUsedUp(entry, v, spots, { ...did, want: true }), failed),
      });
    }
    if (!did.another) {
      buttons.push({
        label: 'I have another one',
        // Moving out of Empties takes it off the list, so Buy again is put back after.
        onPress: () =>
          save(entry.id, version, anotherOnePatch)
            .then((v) => (did.want ? save(entry.id, v, { on_list: true }) : v))
            .then((v) => afterUsedUp(entry, v, spots, { ...did, another: true }), failed),
      });
    }
    const message = did.another
      ? `Used up, and the new one is in Have${did.want ? ' and Want' : ''}`
      : did.want
        ? 'Marked as used up and added to Want'
        : 'Marked as used up';
    show({
      message,
      undo:
        did.want || did.another
          ? undefined
          : () => undo.mutateAsync({ before: entry, version, did: 'usedUp', spots }).then((r) => show({ message: undoneMessage(r) }), failed),
      buttons,
    });
  };

  const run = (entry: LibraryEntry, key: SwipeKey) => {
    setOpenId(null);
    if (saving.has(entry.id)) return;
    const patch = swipePatch(entry, key);
    if (patch === 'delete') {
      const name = `${entry.name}${whichShade(entry, products)}`;
      const go = () => whileSaving(entry.id, remove.mutateAsync(entry).then(() => show({ message: `Removed ${name}` }), failed));
      if (process.env.EXPO_OS === 'web') {
        if (globalThis.confirm?.(`Remove ${name} from your products? ${removeBody(entry, spotsOf(entry.id).length > 0)}`)) go();
        return;
      }
      Alert.alert(
        `Remove ${name} from your products?`,
        removeBody(entry, spotsOf(entry.id).length > 0),
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Remove', style: 'destructive', onPress: go },
        ],
      );
      return;
    }
    // Used up takes it off your shelf: remember where it stood, for Undo.
    const spots = spotsOf(entry.id);
    whileSaving(
      entry.id,
      save(entry.id, entry.version, patch).then((v) => {
        if (key === 'usedUp') return afterUsedUp(entry, v, spots);
        show({ message: swipeDone[key] });
      }, failed),
    );
  };

  const dismiss = useCallback(() => setToast(null), []);
  return { openId, setOpenId, run, saving, toast, dismiss, busy: update.isPending || remove.isPending || undo.isPending };
}

function ViewButton({ view, icon, label, current }: { view: ProfileView; icon: IconName; label: string; current: ProfileView }) {
  const on = view === current;
  return (
    <Pressable
      onPress={() => setProfileView(view)}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      hitSlop={4}
      style={({ pressed }) => [styles.viewButton, on && styles.viewButtonOn, pressed && styles.pressed]}
    >
      <Icon name={icon} size={18} strokeWidth={1.75} color={on ? colors.ground : colors.ink} />
    </Pressable>
  );
}

function ListRow({
  entry,
  tab,
  inRoutine,
  rated,
  actions,
  onAction,
  saving,
}: {
  entry: LibraryEntry;
  tab: OwnershipStatus;
  inRoutine: boolean;
  /** In rating order: each row says its rating, or the order looks random. */
  rated: boolean;
  actions: readonly SwipeAction[];
  onAction: (key: SwipeKey) => void;
  /** Its swipe is on its way. */
  saving: boolean;
}) {
  const line = listLine(entry, new Date(), tab);
  const stars = rated ? entry.rating : null;
  return (
    <Pressable
      onPress={() => openItem(entry.id)}
      // The swipe actions, for screen readers and Switch Control (D110).
      accessibilityActions={actions.map((a) => ({ name: a.key, label: a.label }))}
      onAccessibilityAction={(ev) => onAction(ev.nativeEvent.actionName as SwipeKey)}
      accessibilityRole="button"
      accessibilityLabel={[describeEntry(entry), inRoutine ? 'In your routine' : null, rated ? (stars ? `Rated ${stars} out of 5` : 'Not rated') : null, line.text].filter(Boolean).join('. ')}
      accessibilityState={{ busy: saving }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.thumb} accessible={false} importantForAccessibility="no-hide-descendants">
        <Bottle uri={entry.imageUrl} own={entry.ownPhoto} category={entry.category} name={entry.name} scale={0.55} photoHeight={42} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.brand} numberOfLines={1}>
          {/* With its shade or size, so two shades of one product can be told apart. */}
          {[entry.brand, entry.variant].filter(Boolean).join(' · ')}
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
        {line.text || rated ? (
          <View style={styles.lineRow}>
            {stars ? <Icon name="star" size={12} filled /> : null}
            {rated ? <Text style={[styles.line, stars ? styles.stars : null]}>{stars ?? 'Not rated'}</Text> : null}
            {rated && line.text ? <Text style={styles.line}>·</Text> : null}
            <Text style={[styles.line, styles.flexShrink, line.warn && styles.lineWarn]} numberOfLines={1}>
              {line.text}
            </Text>
          </View>
        ) : null}
      </View>
      {saving ? <ActivityIndicator color={colors.ink} /> : null}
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, marginBottom: space.xs },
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
  row: { minHeight: ROW_HEIGHT, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: 1, borderColor: colors.rule },
  thumb: { width: 48, height: 48, borderRadius: 10, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  brand: { ...text.small, color: colors.inkSoft },
  product: { ...text.label, color: colors.ink },
  line: { ...text.small, color: colors.inkSoft },
  lineWarn: { fontFamily: fonts.semibold, color: colors.ink },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stars: { fontFamily: fonts.semibold, color: colors.ink },
});
