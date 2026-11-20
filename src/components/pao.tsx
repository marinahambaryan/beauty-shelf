import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, Text as SvgText } from 'react-native-svg';

import { colors, fonts, radius, space, touchTarget } from '@/theme/tokens';

/**
 * The open-jar symbol from the pack ("period after opening"): a jar with its lid lifted and
 * the months printed on it, "12M". Decorative: the control around it says "12 months".
 */
export function JarMark({ months, size = 44, color = colors.ink }: { months: number; size?: number; color?: string }) {
  const stroke = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" pointerEvents="none">
      <Path {...stroke} d="M7 16h26v16.5a3.5 3.5 0 0 1-3.5 3.5h-19A3.5 3.5 0 0 1 7 32.5z" />
      <Path {...stroke} d="M5.5 12.2 31.6 5.6l1.1 4.1L6.6 16.3z" />
      <SvgText
        x={20}
        y={30.5}
        fill={color}
        fontFamily={fonts.bold}
        fontWeight="700"
        fontSize={months >= 10 ? 10 : 12}
        textAnchor="middle"
      >
        {`${months}M`}
      </SvgText>
    </Svg>
  );
}

/**
 * How long a product lasts once opened, picked by its open-jar symbol instead of words, so it
 * matches what's printed on the pack. Tapping the chosen one again clears it.
 */
export function LastsChoice({
  options,
  value,
  onChange,
  onClear,
}: {
  options: readonly number[];
  value: number | null;
  onChange: (months: number) => void;
  onClear?: () => void;
}) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Lasts after opening">
      {options.map((m) => {
        const selected = m === value;
        return (
          <Pressable
            key={m}
            onPress={() => (selected && onClear ? onClear() : onChange(m))}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={`${m} months`}
            accessibilityHint={selected && onClear ? 'Tap again to clear' : undefined}
            style={({ pressed }) => [styles.choice, selected && styles.selected, pressed && styles.pressed]}
          >
            <JarMark months={m} color={selected ? colors.ground : colors.ink} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  choice: {
    minWidth: 72,
    minHeight: touchTarget + 12,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    backgroundColor: colors.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.ink },
  pressed: { opacity: 0.55 },
});
