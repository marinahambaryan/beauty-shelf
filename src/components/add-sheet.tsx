import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBrandsLike } from '@/data/queries';
import type { OwnershipStatus } from '@/domain/library';
import { splitBrand } from '@/domain/product-names';
import { colors, radius, space, stone, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { Sheet } from './sheet';
import { Text } from './text';

/** The tab bar's height (a 44 pt button in 6 pt padding) and gap from the bottom, as in app-tabs. */
const TAB_BAR_HEIGHT = 56;

/**
 * The round + in the bottom-right corner of Profile, just above the tab bar (D69, canvas
 * AddFabCorner). It opens the add sheet.
 */
export function AddButton({ onPress }: { onPress: () => void }) {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, space.lg) + space.sm + TAB_BAR_HEIGHT + space.lg;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Add a product"
      style={({ pressed }) => [styles.fab, { bottom }, pressed && styles.pressed]}
    >
      <Icon name="plus" size={26} strokeWidth={2.2} color={colors.ground} />
    </Pressable>
  );
}

/**
 * Three ways to add a product: search by photo, a shop link, or by hand. From Search (D92) it
 * starts from what was typed and the category chosen: "Add “toner”", and Type it in opens with them.
 */
export function AddSheet({
  visible,
  onClose,
  name,
  category,
  to,
}: {
  visible: boolean;
  onClose: () => void;
  name?: string;
  category?: string | null;
  /** The tab you're on: the form starts there. */
  to?: OwnershipStatus;
}) {
  const typed = name?.trim() ?? '';
  const brands = useBrandsLike(typed, visible).data ?? [];
  const start = splitBrand(typed, brands);
  const where = to && to !== 'owned' ? { to } : {};
  const manual: Href = { pathname: '/add/manual', params: { ...(start.brand ? { brand: start.brand } : {}), ...(start.name ? { name: start.name.charAt(0).toUpperCase() + start.name.slice(1) } : {}), ...(category ? { category } : {}), ...where } };
  return (
    <Sheet visible={visible} onClose={onClose}>
      {(close) => {
        const go = (href: Href) => close(() => router.push(href));
        return (
          <>
            <Text style={styles.heading} accessibilityRole="header">
              {typed ? `Add “${typed}”` : 'Add a product'}
            </Text>
            <Row icon="camera" title="Take a photo" sub="We find it, or fill it in for you" onPress={() => go({ pathname: '/add/photo', params: where })} />
            <Row icon="link" title="Paste a link" sub="From any shop or brand site" onPress={() => go({ pathname: '/add/link', params: where })} />
            <Row icon="edit" title="Type it in" sub="No photo? Add it by hand" onPress={() => go(manual)} last />
          </>
        );
      }}
    </Sheet>
  );
}

function Row({ icon, title, sub, onPress, last = false }: { icon: IconName; title: string; sub: string; onPress: () => void; last?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      style={({ pressed }) => [styles.row, !last && styles.rule, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Icon name={icon} size={20} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      <Icon name="chevronRight" size={16} strokeWidth={2} color={stone[500]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: space.xl,
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 10px 28px rgba(0, 0, 0, 0.22)',
  },
  heading: { ...text.subheading, color: colors.ink, paddingBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.sm },
  rule: { borderBottomWidth: 1, borderColor: colors.rule },
  icon: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  title: { ...text.strong, color: colors.ink },
  sub: { ...text.caption, color: colors.inkSoft },
  pressed: { opacity: 0.55 },
});
