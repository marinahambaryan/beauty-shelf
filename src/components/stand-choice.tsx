import { Pressable, StyleSheet, View } from 'react-native';

import type { ProductCategory } from '@/domain/library';
import { colors, radius, space, text } from '@/theme/tokens';
import { Icon } from './icons';
import { Bottle, Polaroid } from './shelf';
import { Text } from './text';

export type StandLook = 'cut' | 'polaroid';

/**
 * How a photo with a cut-out stands on the shelf (D85, option B on the canvas): both looks side
 * by side as cards, the chosen one with a black frame and a tick. Large on "On your shelf",
 * small on the product page.
 */
export function StandChoice({
  cutUri,
  photoUri,
  name,
  category,
  value,
  onChange,
  small = false,
  disabled = false,
}: {
  cutUri: string;
  photoUri: string;
  name: string;
  category: ProductCategory;
  value: StandLook;
  onChange: (look: StandLook) => void;
  small?: boolean;
  disabled?: boolean;
}) {
  const art = small ? 84 : 112;
  const cards: { look: StandLook; label: string; art: React.ReactNode }[] = [
    { look: 'cut', label: 'Cut out', art: <Bottle uri={cutUri} category={category} name={name} photoHeight={art} /> },
    { look: 'polaroid', label: 'Polaroid', art: <Polaroid uri={photoUri} name={name} height={art - 10} /> },
  ];
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="How it stands on your shelf">
      {cards.map((c) => {
        const on = value === c.look;
        return (
          <Pressable
            key={c.look}
            onPress={() => !on && onChange(c.look)}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on, disabled }}
            accessibilityLabel={c.label}
            style={({ pressed }) => [styles.card, on ? styles.cardOn : null, pressed && !on ? styles.pressed : null]}
          >
            <View style={[styles.art, { height: art }]}>{c.art}</View>
            <Text style={styles.label}>{c.label}</Text>
            {on ? (
              <View style={styles.tick}>
                <Icon name="check" size={12} color={colors.ground} strokeWidth={3} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.md },
  card: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: space.xs + 2,
    paddingTop: space.md,
    paddingBottom: space.sm + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.ground,
  },
  cardOn: { borderWidth: 2.5, borderColor: colors.ink },
  pressed: { opacity: 0.7 },
  art: { alignItems: 'center', justifyContent: 'flex-end' },
  label: { ...text.strong, color: colors.ink },
  tick: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
