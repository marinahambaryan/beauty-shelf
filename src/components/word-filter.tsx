import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, fonts, space } from '@/theme/tokens';
import { Text, TEXT_GROWS_LITTLE } from './text';

/** A row of words, the chosen one circled by hand (D127): ALL · OPEN · SPARES. */
export function WordFilter<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** What it chooses, for screen readers. */
  label: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
      accessibilityLabel={label}
    >
      {options.map((o) => (
        <Word key={o.value} label={o.label} on={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </ScrollView>
  );
}

function Word({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const [width, setWidth] = useState(0);
  return (
    <Pressable
      onPress={onPress}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      style={({ pressed }) => [styles.word, pressed && styles.pressed]}
    >
      {on && width ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width={width} height={44} viewBox="0 0 100 44" preserveAspectRatio="none">
            <Path
              d="M22 7C47 2 88 3 96 17c5 13-20 21-49 21C19 38 1 32 3 20 5 9 28 4 62 6"
              stroke={colors.ink}
              strokeWidth={1.7}
              strokeLinecap="round"
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
          </Svg>
        </View>
      ) : null}
      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.label, on && styles.labelOn]}>
        {label.toUpperCase()}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Scrolls to the screen's edges, past the page's side margins.
  scroll: { flexGrow: 0, marginHorizontal: -space.xl },
  row: { paddingHorizontal: space.sm, gap: space.xs },
  word: { height: 44, paddingHorizontal: 14, justifyContent: 'center' },
  label: { fontFamily: fonts.medium, fontSize: 13, letterSpacing: 1.1, color: colors.ink },
  labelOn: { fontFamily: fonts.bold },
  pressed: { opacity: 0.5 },
});
