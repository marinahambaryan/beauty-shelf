import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { colors, text } from '@/theme/tokens';
import { Icon } from './icons';
import { Text } from './text';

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

/**
 * The same credit as a small ⓘ on the photo itself (product page tidy-up): tap it for who
 * took the photo and the Source link, so the credit stays with the photo without a line
 * of small print under the title.
 */
export function CreditBadge({ credit, sourceUrl }: { credit: string | null; sourceUrl: string | null }) {
  const [open, setOpen] = useState(false);
  if (!credit && !sourceUrl) return null;
  return (
    <>
      {open ? (
        <View style={styles.pop} accessibilityLiveRegion="polite">
          {credit ? <Text style={styles.popText}>{credit}</Text> : null}
          {sourceUrl ? (
            <Pressable
              onPress={() => Linking.openURL(sourceUrl).catch(() => undefined)}
              accessibilityRole="link"
              accessibilityLabel="Product details on Open Beauty Facts"
              hitSlop={8}
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
            >
              <Text style={[styles.popText, styles.underline]}>Source</Text>
              <Icon name="external" size={11} color={colors.ground} />
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={open ? 'Hide photo credit' : 'Photo credit'}
        hitSlop={8}
        style={({ pressed }) => [styles.badge, pressed && styles.pressed]}
      >
        <Icon name="info" size={18} strokeWidth={2} />
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ground,
    boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12)',
  },
  pop: {
    position: 'absolute',
    right: 14,
    bottom: 54,
    maxWidth: 260,
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: colors.ink,
    boxShadow: '0 8px 20px rgba(0, 0, 0, 0.2)',
  },
  popText: { ...text.small, color: colors.ground },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 },
  text: { ...text.small, color: colors.inkSoft },
  underline: { textDecorationLine: 'underline' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  pressed: { opacity: 0.55 },
});
