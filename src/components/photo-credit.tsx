import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, text } from '@/theme/tokens';
import { Icon } from './icons';

/**
 * Who took a catalogue photo and where the product's details came from (D43). The photo's
 * licence (CC BY-SA) asks for this credit wherever the photo is shown large.
 */
export function PhotoCredit({ credit, sourceUrl }: { credit: string | null; sourceUrl: string | null }) {
  if (!credit && !sourceUrl) return null;
  return (
    <View style={styles.row}>
      {credit ? <Text style={styles.text}>{credit}</Text> : null}
      {sourceUrl ? (
        <Pressable
          onPress={() => Linking.openURL(sourceUrl).catch(() => undefined)}
          accessibilityRole="link"
          accessibilityLabel="Product details on Open Beauty Facts"
          hitSlop={8}
          style={({ pressed }) => [styles.link, pressed && styles.pressed]}
        >
          <Text style={[styles.text, styles.underline]}>Source</Text>
          <Icon name="external" size={11} color={colors.inkSoft} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 },
  text: { ...text.small, color: colors.inkSoft },
  underline: { textDecorationLine: 'underline' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  pressed: { opacity: 0.55 },
});
