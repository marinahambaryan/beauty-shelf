import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { JAR_MONTHS, packDateOf, packLabel, packParts } from '@/domain/expiry';
import { colors, fonts, radius, space, stone, text } from '@/theme/tokens';
import { Icon } from './icons';
import { JarMark } from './pao';
import { AppText, TextAction, TextField } from './ui';

const ROW = 36;
const VISIBLE = 5;

/**
 * The open-jar symbol, drawn large and light, with the months written on it as text so it
 * can change as you choose (D50). Decorative: the controls beside it carry the words.
 */
export function ThinJar({ label, size = 104, underline = false }: { label: string; size?: number; underline?: boolean }) {
  return (
    <View style={{ width: size, height: size }} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Path d="M22 54h76v44a10 10 0 0 1-10 10H32a10 10 0 0 1-10-10z" fill="none" stroke={colors.ink} strokeWidth={2.4} strokeLinejoin="round" />
        <G transform="rotate(-22 22 50)">
          <Rect x={18} y={42} width={84} height={9} rx={2.5} fill="none" stroke={colors.ink} strokeWidth={2.4} strokeLinejoin="round" />
        </G>
      </Svg>
      <View style={[styles.jarLabel, { top: size * 0.555 }]}>
        <Text style={[styles.jarText, { fontSize: Math.round((size * 26) / 120) }, underline && styles.jarUnderline]}>{label}</Text>
      </View>
    </View>
  );
}

/**
 * A short wheel: five rows, the middle one chosen. Scroll or tap a row; screen readers get
 * one adjustable control ("12 months", swipe up or down).
 */
export function Wheel({
  items,
  index,
  onIndex,
  accessibilityLabel,
}: {
  items: readonly string[];
  index: number;
  onIndex: (i: number) => void;
  accessibilityLabel: string;
}) {
  const ref = useRef<ScrollViewInstance>(null);
  // The row under the band while scrolling; otherwise the chosen one.
  const [live, setLive] = useState<number | null>(null);
  const clamp = (i: number) => Math.max(0, Math.min(items.length - 1, i));
  // Follow a change from outside (e.g. the usual value filled in).
  useEffect(() => {
    ref.current?.scrollTo({ y: index * ROW, animated: false });
  }, [index]);
  const settle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = clamp(Math.round(e.nativeEvent.contentOffset.y / ROW));
    setLive(null);
    ref.current?.scrollTo({ y: i * ROW, animated: true });
    if (i !== index) onIndex(i);
  };
  return (
    <View
      style={styles.wheel}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: items[index] }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onIndex(clamp(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1)))}
    >
      <View style={styles.band} pointerEvents="none" />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: index * ROW }}
        contentContainerStyle={styles.wheelContent}
        scrollEventThrottle={16}
        onScroll={(e) => setLive(clamp(Math.round(e.nativeEvent.contentOffset.y / ROW)))}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={(e) => {
          // Web and slow drags end without momentum.
          if (!e.nativeEvent.velocity || Math.abs(e.nativeEvent.velocity.y) < 0.05) settle(e);
        }}
      >
        {items.map((item, i) => {
          const away = Math.abs(i - (live ?? index));
          return (
            <Pressable
              key={item}
              onPress={() => {
                ref.current?.scrollTo({ y: i * ROW, animated: true });
                onIndex(i);
              }}
              style={styles.wheelRow}
            >
              <Text style={[styles.wheelText, away === 0 ? styles.wheelOn : away === 1 ? styles.wheelNear : styles.wheelFar]}>{item}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const monthsLabel = (m: number) => `${m} months`;

/**
 * Lasts after opening: one light open-jar symbol and a wheel of the usual periods; the
 * number in the jar follows the wheel. "Another number" swaps the wheel for a field.
 */
export function LastsPicker({
  value,
  onChange,
  usual,
}: {
  value: number;
  onChange: (months: number | null) => void;
  usual: { months: number; kind: string } | null;
}) {
  const onWheel = (JAR_MONTHS as readonly number[]).includes(value);
  const [typing, setTyping] = useState(!onWheel);
  const [typed, setTyped] = useState(onWheel ? '' : String(value));
  const hint = usual ? `${usual.kind.charAt(0).toUpperCase()}${usual.kind.slice(1)} usually say ${usual.months}M` : 'Match the number on your pack’s jar';

  return (
    <View style={styles.picker}>
      <View style={styles.pickerRow}>
        <ThinJar label={typing ? `${typed || '–'}M` : `${value}M`} underline={typing} />
        {typing ? (
          <View style={styles.flex}>
            <TextField
              label="Months on your jar"
              value={typed}
              onChangeText={(v) => {
                const digits = v.replace(/\D/g, '').slice(0, 2);
                setTyped(digits);
                const n = Number(digits);
                onChange(n >= 1 && n <= 60 ? n : null);
              }}
              keyboardType="number-pad"
              autoFocus
              maxLength={2}
            />
          </View>
        ) : (
          <View style={styles.flex}>
            <Wheel
              items={JAR_MONTHS.map(monthsLabel)}
              index={Math.max(0, JAR_MONTHS.indexOf(value as (typeof JAR_MONTHS)[number]))}
              onIndex={(i) => onChange(JAR_MONTHS[i] ?? null)}
              accessibilityLabel="Lasts after opening"
            />
          </View>
        )}
      </View>
      <View style={styles.hintRow}>
        <AppText variant="bodySoft">{typing ? 'Type the number on your jar' : hint}</AppText>
        <TextAction
          label={typing ? 'Back to the usual ones' : 'Another number'}
          onPress={() => {
            if (typing) {
              setTyping(false);
              onChange(usual?.months ?? 12);
            } else {
              setTyping(true);
              setTyped('');
            }
          }}
        />
      </View>
    </View>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The date printed on the pack: month and year wheels. Stored as that month's last day. */
export function PackPicker({ value, onChange, now = new Date() }: { value: string; onChange: (iso: string | null) => void; now?: Date }) {
  const first = now.getFullYear() - 1;
  const years = Array.from({ length: 12 }, (_, i) => first + i);
  const { year, month } = packParts(value);
  return (
    <View style={styles.picker}>
      <View style={styles.pickerRow}>
        <View style={styles.packIcon} accessible={false}>
          <Icon name="clock" size={30} strokeWidth={1.6} />
        </View>
        <View style={styles.flex}>
          <Wheel items={MONTHS} index={month - 1} onIndex={(i) => onChange(packDateOf(year, i + 1))} accessibilityLabel="Month on the pack" />
        </View>
        <View style={styles.flex}>
          <Wheel
            items={years.map(String)}
            index={Math.max(0, years.indexOf(year))}
            onIndex={(i) => onChange(packDateOf(years[i] ?? year, month))}
            accessibilityLabel="Year on the pack"
          />
        </View>
      </View>
      <View style={styles.hintRow}>
        <AppText variant="bodySoft">Often after “EXP” or an hourglass.</AppText>
        <TextAction label="Remove" tone="danger" onPress={() => onChange(null)} />
      </View>
    </View>
  );
}

/** A default pack date to start the wheels from: two years from now. */
export const startingPackDate = (now = new Date()) => packDateOf(now.getFullYear() + 2, now.getMonth() + 1);

/** One quiet row that opens what's under it in place (D50, canvas JarV4). */
export function ExpiryRow({
  label,
  value,
  sub,
  jar,
  open,
  onPress,
  last = false,
  children,
}: {
  label: string;
  value: string;
  sub?: string;
  /** Months to show as a small open-jar symbol beside the value; null shows an empty jar instead of the value. */
  jar?: number | null;
  open: boolean;
  onPress: () => void;
  last?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.row, !last && styles.rowRule]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={[label, value, sub].filter(Boolean).join(', ')}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.rowHead, pressed && styles.pressed]}
      >
        <Text style={styles.rowLabel}>{label}</Text>
        <View style={styles.rowRight}>
          <View style={styles.rowValue}>
            {jar !== undefined ? <JarMark months={jar} size={jar ? 24 : 28} color={jar ? colors.ink : stone[500]} /> : null}
            {/* Not set yet: the empty jar says it; screen readers still hear "Add". */}
            {jar === null ? null : <Text style={[styles.rowValueText, value === 'Add' && styles.soft]}>{value}</Text>}
          </View>
          {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
        </View>
        <View style={open ? styles.chevronOpen : undefined}>
          <Icon name="chevronRight" size={16} strokeWidth={2} color={stone[500]} />
        </View>
      </Pressable>
      {open ? <View style={styles.rowBody}>{children}</View> : null}
    </View>
  );
}

export { packLabel, monthsLabel };

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.55 },
  jarLabel: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  jarText: { fontFamily: fonts.semibold, color: colors.ink, lineHeight: undefined },
  jarUnderline: { borderBottomWidth: 1.5, borderColor: stone[500], paddingBottom: 2 },
  wheel: { height: ROW * VISIBLE, borderRadius: radius.lg, backgroundColor: colors.wash, overflow: 'hidden' },
  band: {
    position: 'absolute',
    left: space.sm,
    right: space.sm,
    top: ROW * 2,
    height: ROW,
    borderRadius: radius.md,
    backgroundColor: colors.ground,
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
  },
  wheelContent: { paddingVertical: ROW * 2 },
  wheelRow: { height: ROW, alignItems: 'center', justifyContent: 'center' },
  wheelText: { ...text.body },
  wheelOn: { ...text.strong, fontSize: 17, color: colors.ink },
  wheelNear: { color: colors.inkMuted },
  wheelFar: { color: stone[300] },
  picker: { gap: space.sm },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  hintRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm },
  packIcon: { width: 44, alignItems: 'center' },
  row: {},
  rowRule: { borderBottomWidth: 1, borderColor: colors.rule },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: 6 },
  rowLabel: { flex: 1, ...text.body, color: colors.ink },
  rowRight: { alignItems: 'flex-end' },
  rowValue: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowValueText: { ...text.strong, color: colors.ink },
  soft: { color: colors.inkSoft },
  rowSub: { ...text.small, color: colors.inkSoft },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  rowBody: { paddingBottom: space.lg },
});
