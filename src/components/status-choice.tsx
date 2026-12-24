import { Pressable, StyleSheet, View } from 'react-native';

import type { OwnershipStatus } from '@/domain/library';
import { colors, fonts, radius, space, text } from '@/theme/tokens';
import { Icon, STATUS_ICON } from './icons';
import { Text, TEXT_GROWS_LITTLE } from './text';

/** Past, present, future (D82): the same order as the Profile tabs. */
const CHOICES: { value: OwnershipStatus; label: string }[] = [
  { value: 'finished', label: 'Empties' },
  { value: 'owned', label: 'Have' },
  { value: 'wishlist', label: 'Want' },
];

/** "Add to  Empties · Have · Want", just above the Add button (canvas A1b). Have unless changed. */
export function StatusChoice({ value, onChange }: { value: OwnershipStatus; onChange: (v: OwnershipStatus) => void }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.kicker}>ADD TO</Text>
      <View style={styles.track} accessibilityRole="radiogroup" accessibilityLabel="Add to">
        {CHOICES.map((c) => {
          const on = c.value === value;
          return (
            <Pressable
              key={c.value}
              onPress={() => onChange(c.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on }}
              accessibilityLabel={c.label}
              style={({ pressed }) => [styles.option, on && styles.on, pressed && !on && styles.pressed]}
            >
              <Icon name={STATUS_ICON[c.value]} size={16} color={on ? colors.ground : colors.ink} strokeWidth={2} />
              <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.label, on && styles.labelOn]}>{c.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  kicker: { ...text.caption, fontFamily: fonts.semibold, letterSpacing: 1, color: colors.inkSoft },
  track: { flexDirection: 'row', gap: space.xs + 2, padding: space.xs, borderRadius: radius.full, backgroundColor: colors.chip },
  option: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs + 2, borderRadius: radius.full },
  on: { backgroundColor: colors.ink },
  pressed: { opacity: 0.6 },
  label: { ...text.strong, color: colors.ink },
  labelOn: { color: colors.ground },
});
