import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { LibraryEntry } from '@/data/library';
import type { OwnershipStatus } from '@/domain/library';
import { spareCount, type SpareGroup } from '@/domain/my-shelf';
import { colors, fonts, radius, space, text } from '@/theme/tokens';
import { Icon, STATUS_ICON } from './icons';
import { openItem } from './ProductRow';
import { Bottle, ledgesOf, ShelfLedge, type ShelfProduct } from './shelf';
import { Text, TEXT_GROWS_LITTLE } from './text';

/** Ledges of Also open on My shelf; the rest is behind See all, so the drawer stays in reach. */
const OPEN_LEDGES = 2;
/** How many different spares peek out of the drawer. */
const PEEKING = 4;
const TILE_PHOTOS = 3;

const describe = (e: LibraryEntry) => [e.brand, e.name, e.variant].filter(Boolean).join(', ');

/** Profile on one of its tabs. `at` makes each tap count, also when that tab was asked for before. */
const openTab = (view: OwnershipStatus) => router.navigate({ pathname: '/profile', params: { view, at: String(Date.now()) } });

/** What's open besides your routine, on the same glass. */
export function AlsoOpen({ items }: { items: readonly LibraryEntry[] }) {
  if (!items.length) return null;
  const ledges = ledgesOf(
    items.map((e): ShelfProduct => ({
      key: e.id,
      uri: e.imageUrl,
      own: e.ownPhoto,
      category: e.category,
      name: e.name,
      sub: e.variant,
      label: describe(e),
      onPress: () => openItem(e.id),
    })),
  );
  const more = ledges.length > OPEN_LEDGES;
  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          Also open
        </Text>
        {more ? (
          <Pressable
            onPress={() => openTab('owned')}
            accessibilityRole="button"
            accessibilityLabel={`See all in Have. ${items.length} also open`}
            hitSlop={12}
            style={({ pressed }) => [styles.all, pressed && styles.pressed]}
          >
            <Text style={styles.allLabel}>{`See all ${items.length}`}</Text>
            <Icon name="chevronRight" size={14} strokeWidth={2} />
          </Pressable>
        ) : (
          <Text style={styles.count}>{items.length}</Text>
        )}
      </View>
      <View style={styles.ledges}>
        {ledges.slice(0, OPEN_LEDGES).map((ledge) => (
          <ShelfLedge key={ledge[0]?.key} products={ledge} />
        ))}
      </View>
    </View>
  );
}

/** The drawer under the shelf: what you have but haven't opened. Tap it to see them. */
export function SparesDrawer({ groups }: { groups: readonly SpareGroup<LibraryEntry>[] }) {
  if (!groups.length) return null;
  const total = spareCount(groups);
  return (
    <Pressable
      onPress={() => router.push('/spares')}
      accessibilityRole="button"
      accessibilityLabel={`Spares, ${total} not opened yet. Open the drawer`}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <View style={styles.head}>
        <Text style={styles.title}>Spares</Text>
        <Text style={styles.count}>{`${total}, not opened yet`}</Text>
      </View>
      <View style={styles.drawer}>
        <View style={styles.inside}>
          {groups.slice(0, PEEKING).map(({ key, items }) => {
            const e = items[0];
            return e ? (
              <View key={key}>
                <Bottle uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} sub={e.variant} photoHeight={92} />
                {items.length > 1 ? (
                  <View style={styles.times}>
                    <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.timesLabel}>{`×${items.length}`}</Text>
                  </View>
                ) : null}
              </View>
            ) : null;
          })}
        </View>
        <View style={styles.front}>
          <View style={styles.handle} />
        </View>
      </View>
    </Pressable>
  );
}

/** Empties or Want as a small tile with its last few products. */
export function StatusTile({ status, title, items }: { status: OwnershipStatus; title: string; items: readonly LibraryEntry[] }) {
  return (
    <Pressable
      onPress={() => openTab(status)}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${items.length}`}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <View style={styles.tileHead}>
        <Icon name={STATUS_ICON[status]} size={18} />
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.tileTitle}>
          {title}
        </Text>
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.tileCount}>
          {items.length}
        </Text>
      </View>
      <View style={[styles.tilePhotos, status === 'finished' && styles.faded]}>
        {items.slice(0, TILE_PHOTOS).map((e) => (
          <Bottle key={e.id} uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} photoHeight={46} />
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  title: { ...text.section, color: colors.ink },
  count: { ...text.caption, color: colors.inkSoft },
  all: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  allLabel: { ...text.strongSm, color: colors.ink },
  ledges: { gap: space.sm },
  drawer: { height: 112, marginTop: 10, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.bottle },
  inside: { flexDirection: 'row', justifyContent: 'space-evenly', paddingTop: space.md, paddingHorizontal: space.md },
  front: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 40,
    backgroundColor: colors.wash,
    borderWidth: 1,
    borderColor: colors.ledge,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: { width: 64, height: 8, borderRadius: radius.full, backgroundColor: colors.ledge },
  times: { position: 'absolute', right: -8, top: 6, height: 22, paddingHorizontal: 7, borderRadius: 11, backgroundColor: colors.ink, justifyContent: 'center' },
  timesLabel: { fontFamily: fonts.bold, fontSize: 12, color: colors.ground },
  tile: { flex: 1, minHeight: 98, borderRadius: radius.lg, backgroundColor: colors.wash, paddingVertical: space.md, paddingHorizontal: 14, justifyContent: 'space-between', gap: 6 },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  tileTitle: { ...text.strong, color: colors.ink },
  tileCount: { ...text.body, color: colors.inkSoft },
  tilePhotos: { height: 46, flexDirection: 'row', alignItems: 'flex-end', gap: space.xs },
  faded: { opacity: 0.55 },
  pressed: { opacity: 0.6 },
});
