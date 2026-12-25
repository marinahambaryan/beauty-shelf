import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { categoryLabel, type ProductCategory } from '@/domain/library';
import { useReduceMotion } from '@/lib/reduce-motion';
import { colors, fonts, space } from '@/theme/tokens';
import { Text, TEXT_GROWS_LITTLE } from './text';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Room the pen circle takes around a word: a little wider and taller than the letters. */
const RING_X = 12;
const RING_H = 36;
const DRAW_MS = 450;

/**
 * The routine's kinds as small caps (D78; canvas "Chips without photos", 3a+): ALL · SKINCARE ·
 * MAKEUP…, thin black, and a pen circle drawn round the one you pick. Picking the picked one
 * again goes back to All. Home shows it only when the shelf holds two kinds or more.
 */
export function KindFilter({
  kinds,
  value,
  onChange,
}: {
  kinds: readonly ProductCategory[];
  value: ProductCategory | null;
  onChange: (kind: ProductCategory | null) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.row}
      contentContainerStyle={styles.content}
      accessibilityRole="tablist"
      accessibilityLabel="Show in your routine"
    >
      <Word label="All" picked={value === null} onPress={() => onChange(null)} />
      {kinds.map((k) => (
        <Word key={k} label={categoryLabel[k]} picked={value === k} onPress={() => onChange(value === k ? null : k)} />
      ))}
    </ScrollView>
  );
}

function Word({ label, picked, onPress }: { label: string; picked: boolean; onPress: () => void }) {
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const [draw] = useState(() => new Animated.Value(picked ? 1 : 0));
  // The circle draws itself when you pick a word, not when the page opens on All.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!picked) return draw.setValue(0);
    if (reduceMotion) return draw.setValue(1);
    draw.setValue(0);
    Animated.timing(draw, { toValue: 1, duration: DRAW_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [picked, reduceMotion, draw]);

  const ringW = width + RING_X * 2;
  const length = ringLength(ringW, RING_H);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: picked }}
      accessibilityLabel={label}
      hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
      style={({ pressed }) => [styles.word, pressed && styles.pressed]}
    >
      {picked && width ? (
        <View pointerEvents="none" style={[styles.ring, { width: ringW, left: -RING_X }]}>
          <Svg width={ringW} height={RING_H}>
            {/* On web the animated path passes a native-only prop to the DOM; there it simply appears. */}
            {Platform.OS === 'web' ? (
              <Path d={ringPath(ringW, RING_H)} fill="none" stroke={colors.ink} strokeWidth={1.6} strokeLinecap="round" />
            ) : (
            <AnimatedPath
              d={ringPath(ringW, RING_H)}
              fill="none"
              stroke={colors.ink}
              strokeWidth={1.6}
              strokeLinecap="round"
              strokeDasharray={[length, length]}
              strokeDashoffset={draw.interpolate({ inputRange: [0, 1], outputRange: [length, 0] })}
            />
            )}
          </Svg>
        </View>
      ) : null}
      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[styles.label, picked && styles.labelPicked]}>
        {label.toUpperCase()}
      </Text>
    </Pressable>
  );
}

/** A loose pen loop drawn on a 100 × 46 grid, stretched to the word; it overshoots where it starts, as a hand does. */
const LOOP = 'M60 5C32 1 6 8 4 23c-2 14 24 20 50 19 26-1 44-8 42-21C94 9 74 3 42 6';
function ringPath(w: number, h: number) {
  let i = 0;
  return LOOP.replace(/-?\d+(\.\d+)?/g, (n) => (Number(n) * (i++ % 2 === 0 ? w / 100 : h / 46)).toFixed(1));
}
/** Near enough the loop's length for the dash that draws it: an ellipse, plus the overshoot. */
function ringLength(w: number, h: number) {
  const a = w * 0.46;
  const b = h * 0.42;
  return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))) * 1.2;
}

const styles = StyleSheet.create({
  row: { marginHorizontal: -space.xl, flexGrow: 0 },
  content: { paddingHorizontal: space.xl + 2, paddingVertical: space.md, gap: 22, alignItems: 'center' },
  word: { justifyContent: 'center', minHeight: 24 },
  ring: { position: 'absolute', top: -6, height: RING_H },
  label: { fontFamily: fonts.light, fontSize: 13, letterSpacing: 1.2, color: colors.ink },
  labelPicked: { fontFamily: fonts.semibold },
  pressed: { opacity: 0.5 },
});
