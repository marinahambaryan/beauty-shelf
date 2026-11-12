import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, fonts, space } from '@/theme/tokens';

/** Width × height of an empty spot, in points, drawn as a dashed outline. */
type Spot = readonly [number, number, number];

const JAR: Spot = [54, 40, 10];
const DROPPER: Spot = [30, 70, 8];
const PUMP: Spot = [40, 88, 12];
const TUBE: Spot = [26, 80, 6];
const BOTTLE: Spot = [34, 84, 10];
const STICK: Spot = [18, 60, 9];
const COMPACT: Spot = [46, 18, 9];
const PENCIL: Spot = [9, 74, 4];
const MINITUBE: Spot = [20, 52, 6];

/** The little shelf on the sign-in screens. */
export const AUTH_SPOTS: readonly (readonly Spot[])[] = [[JAR, DROPPER, PUMP, STICK, COMPACT, TUBE]];
export const SIGN_UP_SPOTS: readonly (readonly Spot[])[] = [[DROPPER, JAR, STICK, TUBE, COMPACT]];

/** Home's empty shelf: two ledges, skincare on top, makeup below. */
export const HOME_SPOTS: readonly (readonly Spot[])[] = [
  [JAR, DROPPER, PUMP, TUBE, BOTTLE],
  [STICK, COMPACT, PENCIL, MINITUBE, COMPACT],
];
/** Profile's small empty shelves, one look per tab. */
export const TAB_SPOTS = {
  finished: [TUBE, [42, 30, 8], DROPPER] as readonly Spot[],
  owned: [JAR, DROPPER, BOTTLE] as readonly Spot[],
  wishlist: [STICK, [36, 58, 8], TUBE] as readonly Spot[],
};

const LEDGE = { height: 9 };

/**
 * An empty shelf drawn as dashed outlines where products will stand, on the same grey
 * ledge as the routine. Optional handwriting above it, with an arrow down; optional
 * faint notes under the ledge (by spot index) to show where yours will go.
 */
export function EmptyShelf({
  ledges,
  note,
  notesUnder,
  width,
  filled = false,
}: {
  ledges: readonly (readonly Spot[])[];
  note?: string;
  notesUnder?: Record<number, string>;
  /** A short shelf (Profile) instead of the full width. */
  width?: number;
  /** Plain grey products instead of dashed spots (the sign-in screens). */
  filled?: boolean;
}) {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.wrap, width ? { width } : null]}>
      {note ? (
        <View style={styles.note}>
          <Text style={styles.noteText}>{note}</Text>
          <Svg width={30} height={26} viewBox="0 0 40 44" style={styles.arrow}>
            <Path
              d="M6 3c10 4 18 14 19 33M19 30l6 7 4-8"
              stroke={colors.ink}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </View>
      ) : null}
      {ledges.map((spots, row) => (
        <View key={row}>
          <View style={[styles.row, width ? styles.rowShort : null]}>
            {spots.map(([w, h, r], i) => (
              <View key={i} style={[styles.spot, filled && styles.spotFilled, { width: w, height: h, borderRadius: r }]} />
            ))}
          </View>
          <View style={styles.ledge} />
          {row === 0 && notesUnder ? (
            <View style={[styles.notes, width ? styles.rowShort : null]}>
              {spots.map((s, i) => (
                <View key={i} style={{ width: Math.max(s[0], 52), alignItems: 'center' }}>
                  {notesUnder[i] ? (
                    <Text numberOfLines={1} style={styles.faintNote}>
                      {notesUnder[i]}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** The words under an empty shelf: a quiet title, one or two lines, and an optional button. */
export function EmptyWords({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <View style={styles.words}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.body}>{body}</Text>
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

/** A pill button that fits its label: the empty states' one action. */
export function PillButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
      <Text style={styles.pillLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  note: { alignSelf: 'flex-start', marginLeft: 16, transform: [{ rotate: '-3deg' }] },
  noteText: { fontFamily: fonts.hand, fontSize: 23, lineHeight: 24, color: colors.ink },
  arrow: { marginLeft: 18, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', paddingHorizontal: 2, minHeight: 96 },
  rowShort: { justifyContent: 'flex-start', gap: 10, paddingLeft: 6, minHeight: 0 },
  spot: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#CFCFCC' },
  spotFilled: { borderWidth: 1, borderStyle: 'solid', backgroundColor: '#F1F1EF' },
  ledge: {
    ...LEDGE,
    backgroundColor: 'rgba(17, 17, 17, 0.04)',
    borderWidth: 1,
    borderColor: '#D4D4D1',
    borderRadius: 3,
    boxShadow: '0 7px 10px -7px rgba(0, 0, 0, 0.3)',
  },
  notes: { height: 24, flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 2 },
  faintNote: { fontFamily: fonts.hand, fontSize: 16, lineHeight: 17, color: '#B5B5B2', paddingTop: 5, transform: [{ rotate: '2deg' }] },
  words: { gap: 6 },
  title: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: '#626262', maxWidth: 320 },
  action: { marginTop: 10, alignItems: 'flex-start' },
  pill: { height: 44, paddingHorizontal: space.xl, borderRadius: 22, backgroundColor: colors.ink, justifyContent: 'center' },
  pillLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ground },
  pressed: { opacity: 0.6 },
});
