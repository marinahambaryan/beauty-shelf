import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useBrandsLike } from '@/data/queries';
import type { OwnershipStatus } from '@/domain/library';
import { splitBrand } from '@/domain/product-names';
import { colors, radius, space, stone, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { Sheet } from './sheet';
import { Text } from './text';

/**
 * Four ways to add a product: the catalogue, a photo, a shop link, or by hand. From Search (D92),
 * where the catalogue has just been looked through, it's the last three, and it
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
  // Search passes what was typed, even when that's nothing.
  const fromSearch = name !== undefined;
  const manual = useManualHref({ typed, category, to, enabled: visible });
  const where = to && to !== 'owned' ? { to } : {};
  return (
    <Sheet visible={visible} onClose={onClose}>
      {(close) => {
        const go = (href: Href) => close(() => router.push(href));
        return (
          <>
            <Text style={styles.heading} accessibilityRole="header">
              {typed ? `Add “${typed}”` : 'Add a product'}
            </Text>
            {fromSearch ? null : <Row icon="search" title="Search the catalogue" sub="By brand, product or shade" onPress={() => go({ pathname: '/add', params: where })} />}
            <Row icon="camera" title="Take a photo" sub="We find it, or fill it in for you" onPress={() => go({ pathname: '/add/photo', params: where })} />
            <Row icon="link" title="Paste a link" sub="From any shop or brand site" onPress={() => go({ pathname: '/add/link', params: where })} />
            <Row icon="edit" title="Type it in" sub="No photo? Add it by hand" onPress={() => go(manual)} last />
          </>
        );
      }}
    </Sheet>
  );
}

/** Type it in, starting from what was typed in Search. */
function useManualHref({ typed, category, to, enabled = true }: { typed: string; category?: string | null; to?: OwnershipStatus; enabled?: boolean }): Href {
  const brands = useBrandsLike(typed, enabled).data ?? [];
  const start = splitBrand(typed, brands);
  return {
    pathname: '/add/manual',
    params: {
      ...(start.brand ? { brand: start.brand } : {}),
      ...(start.name ? { name: start.name.charAt(0).toUpperCase() + start.name.slice(1) } : {}),
      ...(category ? { category } : {}),
      ...(to && to !== 'owned' ? { to } : {}),
    },
  };
}

/** Those three as cards on the page, when Search found nothing (D127). */
export function AddWays({ name, category, to }: { name: string; category?: string | null; to?: OwnershipStatus }) {
  const manual = useManualHref({ typed: name.trim(), category, to });
  const where = to && to !== 'owned' ? { to } : {};
  return (
    <View style={styles.cards}>
      <Row card icon="camera" title="Take a photo" sub="We find it, or fill it in for you" onPress={() => router.push({ pathname: '/add/photo', params: where })} />
      <Row card icon="link" title="Paste a link" sub="From any shop or brand site" onPress={() => router.push({ pathname: '/add/link', params: where })} />
      <Row card icon="edit" title="Type it in" sub={name.trim() ? `Starts with “${name.trim()}”` : 'No photo? Add it by hand'} onPress={() => router.push(manual)} />
    </View>
  );
}

function Row({ icon, title, sub, onPress, last = false, card = false }: { icon: IconName; title: string; sub: string; onPress: () => void; last?: boolean; card?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      style={({ pressed }) => [styles.row, card ? styles.card : !last && styles.rule, pressed && styles.pressed]}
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
  heading: { ...text.subheading, color: colors.ink, paddingBottom: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.sm },
  cards: { gap: space.md },
  card: { minHeight: 72, paddingHorizontal: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  rule: { borderBottomWidth: 1, borderColor: colors.rule },
  icon: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  title: { ...text.strong, color: colors.ink },
  sub: { ...text.caption, color: colors.inkSoft },
  pressed: { opacity: 0.55 },
});
