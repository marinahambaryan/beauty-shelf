import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { useShopLinks } from '@/data/queries';
import { colors, space, text } from '@/theme/tokens';
import { Icon } from './icons';

/**
 * "Where to buy" on a catalogue product's page (D44): the shops the catalogue team linked, in
 * their order. Each opens the shop's page in the browser. Nothing shows until there's a link.
 */
export function WhereToBuy({ productId, productName }: { productId: string; productName: string }) {
  const links = useShopLinks(productId).data ?? [];
  if (links.length === 0) return null;
  return (
    <View style={styles.wrap} accessibilityRole="list" accessibilityLabel={`Where to buy ${productName}`}>
      <Text style={styles.title} accessibilityRole="header">
        Where to buy
      </Text>
      {links.map((link, i) => (
        <Pressable
          key={link.id}
          onPress={() => Linking.openURL(link.url).catch(() => undefined)}
          accessibilityRole="link"
          accessibilityLabel={`${link.shop}, ${link.host}. Opens the shop.`}
          style={({ pressed }) => [styles.row, i > 0 && styles.rule, pressed && styles.pressed]}
        >
          <View style={styles.flex}>
            <Text style={styles.shop}>{link.shop}</Text>
            <Text style={styles.host}>{link.host}</Text>
          </View>
          <Icon name="external" size={16} color={colors.ink} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wrap: { gap: 2 },
  title: { ...text.strong, color: colors.ink, marginBottom: space.xs },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.rule },
  shop: { ...text.name, color: colors.ink },
  host: { ...text.small, color: colors.inkSoft },
  pressed: { opacity: 0.55 },
});
