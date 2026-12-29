import { Image } from 'expo-image';
import { useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { useUsedIn } from '@/data/journal-queries';
import { dayCell, dayCellLabel, monthOf, monthRows, monthTitle, stillOf, WEEKDAYS, weekOf, type JournalEntry, type Shown } from '@/domain/journal';
import { imageSource } from '@/lib/image-source';
import { useReduceMotion } from '@/lib/reduce-motion';
import { colors, fonts, space, text, touchTarget } from '@/theme/tokens';
import { Icon } from './icons';
import { PenRing } from './pen';
import { Text, TEXT_GROWS_LITTLE } from './text';
import { UsedPicture } from './used-ledge';

/** Let go this far to the side, or this fast, and the week changes. */
const FAR = 50;
const FAST = 0.5;
/** How far the new week slides in: under half a day's width, so a quick tap still opens the day it's on. */
const SLIDE = 24;

/**
 * The Journal's calendar (D130): the week you're in, or the whole month under its name. Swipe
 * sideways for the one before or after.
 */
export function JournalCalendar({
  day,
  today,
  shown,
  days,
  onDay,
  onShown,
  onMove,
}: {
  day: string;
  today: string;
  shown: Shown;
  days: ReadonlyMap<string, readonly JournalEntry[]>;
  onDay: (day: string) => void;
  onShown: (shown: Shown) => void;
  /** Goes a week or month back (-1) or on (1); false when there's nothing there yet. */
  onMove: (by: 1 | -1) => boolean;
}) {
  const reduce = useReduceMotion();
  const [x] = useState(() => new Animated.Value(0));
  const now = useRef({ onMove, reduce });
  useLayoutEffect(() => {
    now.current = { onMove, reduce };
  });
  // The handlers only read the ref while a finger moves, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [swipe] = useState(() => {
    const settle = (from?: number) => {
      if (from !== undefined) x.setValue(now.current.reduce ? 0 : from);
      Animated.timing(x, { toValue: 0, duration: now.current.reduce ? 0 : 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    };
    const sideways = (g: { dx: number; dy: number }) => Math.abs(g.dx) > 10 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5;
    return PanResponder.create({
      // Taken from the day under the finger, so a swipe never opens one.
      onMoveShouldSetPanResponderCapture: (_e, g) => sideways(g),
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => {
        if (!now.current.reduce) x.setValue(g.dx * 0.6);
      },
      onPanResponderRelease: (_e, g) => {
        const by = g.dx < 0 ? 1 : -1;
        const moved = (Math.abs(g.dx) > FAR || Math.abs(g.vx) > FAST) && now.current.onMove(by);
        settle(moved ? by * SLIDE : undefined);
      },
      onPanResponderTerminate: () => settle(),
    });
  });

  const month = monthOf(day);
  const rows = shown === 'week' ? [weekOf(day)] : monthRows(month);
  const title = monthTitle(month, today);
  return (
    <View>
      <Pressable
        onPress={() => onShown(shown === 'week' ? 'month' : 'week')}
        accessibilityRole="button"
        accessibilityLabel={shown === 'week' ? `${title}, show the whole month` : `${title}, show one week`}
        accessibilityState={{ expanded: shown === 'month' }}
        // Swiping isn't something everyone can do.
        accessibilityActions={[
          { name: 'earlier', label: `Previous ${shown}` },
          { name: 'later', label: `Next ${shown}` },
        ]}
        onAccessibilityAction={(e) => onMove(e.nativeEvent.actionName === 'later' ? 1 : -1)}
        style={({ pressed }) => [styles.month, pressed && styles.pressed]}
      >
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.monthText}>{title}</Text>
        <View style={shown === 'month' && styles.up}>
          <Icon name="chevronDown" size={18} strokeWidth={2} />
        </View>
      </Pressable>
      <View style={styles.row} accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden>
        {WEEKDAYS.map((w, i) => (
          <Text key={w} maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.weekday, weekOf(today)[i] === today && styles.weekdayNow]}>
            {w}
          </Text>
        ))}
      </View>
      <Animated.View {...swipe.panHandlers} style={{ transform: [{ translateX: x }] }}>
        {rows.map((row, r) => (
          <View key={row.find((d) => d) ?? r} style={styles.row}>
            {row.map((d, i) =>
              d ? <DayButton key={d} day={d} today={today} chosen={d === day} entries={days.get(d)} onPress={() => onDay(d)} /> : <View key={i} style={styles.cell} />,
            )}
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

function DayButton({ day, today, chosen, entries, onPress }: { day: string; today: string; chosen: boolean; entries: readonly JournalEntry[] | undefined; onPress: () => void }) {
  const used = useUsedIn();
  const cell = dayCell(entries);
  const count = entries?.length ?? 0;
  const uri = cell.kind === 'photo' ? (cell.photo.thumbUrl ?? stillOf(cell.photo)) : null;
  return (
    <Pressable
      onPress={onPress}
      disabled={day > today}
      accessibilityRole="button"
      accessibilityLabel={dayCellLabel(day, today, count)}
      accessibilityState={{ selected: chosen, disabled: day > today }}
      style={({ pressed }) => [styles.cell, chosen && styles.above, pressed && styles.pressed]}
    >
      {/* The press is the button's. In a browser, a photo under the pointer would be dragged instead of the week. */}
      <View style={[styles.circle, cell.kind !== 'empty' && styles.filled]} pointerEvents="none">
        {uri ? <Image source={imageSource(uri)} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top center" transition={100} /> : null}
        {cell.kind === 'products' ? (
          <View style={styles.two}>
            {used(cell.products).map((p) => (
              <UsedPicture key={p.key} product={p} width={15} height={30} />
            ))}
          </View>
        ) : null}
        {cell.kind === 'empty' ? null : <View style={[StyleSheet.absoluteFill, cell.kind === 'photo' ? styles.dark : styles.light]} />}
        <Text
          maxFontSizeMultiplier={TEXT_GROWS_LITTLE}
          style={[styles.number, cell.kind === 'photo' ? styles.onPhoto : (cell.kind === 'products' || chosen) && styles.numberInk]}
        >
          {Number(day.slice(8))}
        </Text>
      </View>
      {chosen ? (
        <View style={styles.ring} pointerEvents="none">
          <PenRing size={RING} />
        </View>
      ) : null}
      {count > 1 ? (
        <View style={styles.badge} pointerEvents="none">
          <Text maxFontSizeMultiplier={1} style={styles.badgeText}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const CIRCLE = 42;
const RING = 62;
const styles = StyleSheet.create({
  month: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: touchTarget },
  monthText: { ...text.section, color: colors.ink },
  up: { transform: [{ rotate: '180deg' }] },
  // A little past the page's margins, so the columns are as wide as they can be.
  row: { flexDirection: 'row', marginHorizontal: -3 },
  weekday: { ...text.small, flex: 1, textAlign: 'center', color: colors.inkSoft, paddingVertical: 2 },
  weekdayNow: { fontFamily: fonts.bold, color: colors.ink },
  cell: { flex: 1, height: 54, paddingTop: 6, alignItems: 'center', marginBottom: 6 },
  above: { zIndex: 1 },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  filled: { backgroundColor: colors.tile },
  two: { ...StyleSheet.absoluteFill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 1 },
  dark: { backgroundColor: 'rgba(17, 17, 17, 0.42)' },
  light: { backgroundColor: 'rgba(241, 241, 239, 0.62)' },
  number: { userSelect: 'none', fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.inkSoft },
  numberInk: { color: colors.ink },
  onPhoto: { color: colors.ground, textShadowColor: 'rgba(17, 17, 17, 0.55)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 0 } },
  ring: { position: 'absolute', top: 6 + (CIRCLE - RING) / 2, left: '50%', marginLeft: -RING / 2 },
  badge: {
    position: 'absolute',
    top: 0,
    left: '50%',
    marginLeft: 9,
    minWidth: 18 + 4,
    height: 18 + 4,
    paddingHorizontal: space.xs,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.ground,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { userSelect: 'none', fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, color: colors.ground },
  pressed: { opacity: 0.6 },
});
