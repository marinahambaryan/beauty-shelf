import * as Haptics from 'expo-haptics';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import type { SwipeAction, SwipeKey } from '@/domain/swipe';
import { useReduceMotion } from '@/lib/reduce-motion';
import { colors, fonts } from '@/theme/tokens';
import { Icon } from './icons';
import { Text, TEXT_GROWS_LITTLE } from './text';

const ACTION_WIDTH = 84;
const buzz = () => {
  if (process.env.EXPO_OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

/**
 * A list row you swipe left to show its actions (D110). Swiping only opens them; a tap on one
 * does it, and a tap on the row or a swipe back closes them. Only one row is open at a time:
 * the list says which. `peek` slides it a little and back once, to show swiping is there.
 */
export function SwipeRow({
  actions,
  open,
  onOpenChange,
  onAction,
  peek = false,
  children,
}: {
  actions: readonly SwipeAction[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAction: (key: SwipeKey) => void;
  peek?: boolean;
  children: ReactNode;
}) {
  const width = actions.length * ACTION_WIDTH;
  const [x] = useState(() => new Animated.Value(0));
  const offset = useRef(0);
  const reduceMotion = useReduceMotion();

  const settle = (to: number) => {
    offset.current = to;
    Animated.spring(x, { toValue: to, useNativeDriver: process.env.EXPO_OS !== 'web', bounciness: 0, speed: 18 }).start();
  };

  // The list opens and closes rows (only one open at a time).
  useEffect(() => {
    settle(open ? -width : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, width]);

  // Once: slide far enough to show the main action, then back. Not with Reduce Motion on.
  useEffect(() => {
    if (!peek || !width || reduceMotion) return;
    const t = setTimeout(() => {
      Animated.sequence([
        Animated.timing(x, { toValue: -Math.min(width, ACTION_WIDTH + 24), duration: 360, useNativeDriver: process.env.EXPO_OS !== 'web' }),
        Animated.delay(700),
        Animated.timing(x, { toValue: 0, duration: 320, useNativeDriver: process.env.EXPO_OS !== 'web' }),
      ]).start();
    }, 600);
    return () => clearTimeout(t);
  }, [peek, width, x, reduceMotion]);

  // The responder lives for the row's lifetime; it reads the latest values through a ref.
  const latest = useRef({ width, open, onOpenChange });
  useLayoutEffect(() => {
    latest.current = { width, open, onOpenChange };
  });

  // The handlers only read the refs while the row is touched, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() =>
    PanResponder.create({
      // Only a mostly sideways move is a swipe; up and down still scroll the page.
      onMoveShouldSetPanResponder: (_e, g) =>
        latest.current.width > 0 && Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        const w = latest.current.width;
        let next = offset.current + g.dx;
        // Past the buttons it stretches a little, then stops: a long swipe never does anything.
        if (next < -w) next = -w - Math.min(24, (-w - next) / 4);
        if (next > 0) next = 0;
        x.setValue(next);
      },
      onPanResponderRelease: (_e, g) => {
        const w = latest.current.width;
        const at = offset.current + g.dx;
        const opening = at < -w / 2 || (g.vx < -0.5 && g.dx < 0);
        const closing = g.vx > 0.5 && g.dx > 0;
        const willOpen = opening && !closing;
        settle(willOpen ? -w : 0);
        if (willOpen !== latest.current.open) {
          if (willOpen) buzz();
          latest.current.onOpenChange(willOpen);
        }
      },
      onPanResponderTerminate: () => settle(latest.current.open ? -latest.current.width : 0),
    }),
  );

  return (
    <View style={styles.wrap}>
      <View style={[styles.actions, { width }]} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
        {actions.map((a) => (
          <Pressable
            key={a.key}
            onPress={() => onAction(a.key)}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            style={({ pressed }) => [styles.action, a.main ? styles.actionMain : styles.actionOther, pressed && styles.pressed]}
          >
            <Icon name={a.icon} size={20} color={a.main ? colors.ground : colors.ink} />
            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.actionLabel, a.main && styles.actionLabelMain]} numberOfLines={1}>
              {a.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <Animated.View style={[styles.front, { transform: [{ translateX: x }] }]} {...pan.panHandlers}>
        {children}
        {/* While open, a tap on the row closes it instead of opening the product. */}
        {open ? (
          <Pressable
            onPress={() => onOpenChange(false)}
            accessibilityRole="button"
            accessibilityLabel="Close actions"
            style={StyleSheet.absoluteFill}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  front: { backgroundColor: colors.ground },
  actions: { position: 'absolute', top: 0, right: 0, bottom: 0, flexDirection: 'row' },
  action: { width: ACTION_WIDTH, alignItems: 'center', justifyContent: 'center', gap: 4 },
  actionMain: { backgroundColor: colors.ink },
  actionOther: { backgroundColor: colors.tile },
  actionLabel: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 17, color: colors.ink },
  actionLabelMain: { color: colors.ground },
  pressed: { opacity: 0.7 },
});
