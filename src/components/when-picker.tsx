import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { daysAgo, daysAgoISO, monthGrid, WHEN_STOPS } from '@/domain/dates';
import { todayISO } from '@/domain/library';
import { colors, fonts, radius, space, stone, text } from '@/theme/tokens';
import { Icon } from './icons';
import { Text, TEXT_GROWS_LITTLE } from './text';


/** "1 wk" → "1 week", "3 mo" → "3 months", for VoiceOver. */
const spoken = (label: string) =>
  label.replace(/^(\d+) (wk|mo)$/, (_m, n: string, unit: string) => `${n} ${unit === 'wk' ? 'week' : 'month'}${n === '1' ? '' : 's'}`);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * "About when?" (D67): a row of stops from Today back to 6 months, one tap each; a date
 * between stops fills the line up to where it falls. "Exact date" opens a small month
 * calendar for the actual day. No future dates.
 */
export function WhenPicker({
  value,
  onChange,
  question,
  onCalendar,
}: {
  value: string | null;
  onChange: (iso: string) => void;
  question: string;
  /** Where the calendar is in the window once it has opened, so the page can scroll it into view. */
  onCalendar?: (y: number, height: number) => void;
}) {
  const calendar = useRef<ComponentRef<typeof View>>(null);
  const shown = useRef(false);
  const [exact, setExact] = useState(false);
  const ago = value ? daysAgo(value) : null;
  return (
    <View style={styles.wrap}>
      <Text style={styles.question}>{question}</Text>
      <View style={styles.stops} accessibilityRole="radiogroup" accessibilityLabel={question}>
        <View style={styles.line} />
        {WHEN_STOPS.map((s) => {
          const on = ago === s.days;
          const passed = ago !== null && ago > s.days;
          return (
            <Pressable
              key={s.days}
              onPress={() => {
                onChange(daysAgoISO(s.days));
                setExact(false);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={s.days === 0 ? 'Today' : `About ${spoken(s.label)} ago`}
              hitSlop={{ top: 8, bottom: 8 }}
              style={styles.stop}
            >
              <View style={[styles.dot, passed && styles.dotPassed, on && styles.dotOn]} />
              <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.stopLabel} numberOfLines={1}>
                {s.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable onPress={() => {
          shown.current = false;
          setExact((v) => !v);
        }} accessibilityRole="button" hitSlop={8} style={styles.exactLink}>
        <Text style={styles.exactText}>{exact ? 'Close calendar' : 'Exact date'}</Text>
      </Pressable>
      {exact ? (
        <View
          ref={calendar}
          onLayout={() => {
            // Once, as it opens: not again when a month has a row more.
            if (shown.current) return;
            shown.current = true;
            calendar.current?.measureInWindow((_x, y, _w, h) => onCalendar?.(y, h));
          }}
        >
          <MonthCalendar value={value} onChange={onChange} />
        </View>
      ) : null}
    </View>
  );
}

function MonthCalendar({ value, onChange }: { value: string | null; onChange: (iso: string) => void }) {
  const today = todayISO();
  const start = value ?? today;
  const [cursor, setCursor] = useState({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 });
  const atThisMonth = cursor.y === Number(today.slice(0, 4)) && cursor.m === Number(today.slice(5, 7)) - 1;
  const move = (step: number) => setCursor(({ y, m }) => ({ y: y + Math.floor((m + step) / 12), m: (((m + step) % 12) + 12) % 12 }));
  return (
    <View style={styles.calendar}>
      <View style={styles.calHead}>
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.calTitle}>{`${MONTHS[cursor.m]} ${cursor.y}`}</Text>
        <View style={styles.calNav}>
          <Pressable onPress={() => move(-1)} accessibilityRole="button" accessibilityLabel="Previous month" style={styles.navBtn}>
            <Icon name="back" size={14} strokeWidth={2.2} />
          </Pressable>
          <Pressable
            onPress={() => move(1)}
            disabled={atThisMonth}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            style={[styles.navBtn, atThisMonth && styles.disabled]}
          >
            <Icon name="chevronRight" size={14} strokeWidth={2.2} />
          </Pressable>
        </View>
      </View>
      <View style={styles.week}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} key={i} style={styles.weekday}>
            {d}
          </Text>
        ))}
      </View>
      {monthGrid(cursor.y, cursor.m).map((row, r) => (
        <View key={r} style={styles.week}>
          {row.map((iso, c) => {
            if (!iso) return <View key={c} style={styles.cell} />;
            const future = iso > today;
            const on = iso === value;
            return (
              <Pressable
                key={c}
                onPress={() => onChange(iso)}
                disabled={future}
                accessibilityRole="button"
                accessibilityState={{ selected: on, disabled: future }}
                accessibilityLabel={new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
                style={styles.cell}
              >
                <View style={[styles.day, iso === today && styles.dayToday, on && styles.dayOn]}>
                  <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.dayText, future && styles.dayFuture, on && styles.dayTextOn]}>{Number(iso.slice(8))}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const DOT = 16;
const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  question: { ...text.caption, color: colors.inkSoft },
  stops: { flexDirection: 'row', marginTop: space.xs },
  line: { position: 'absolute', left: '6%', right: '6%', top: DOT / 2 - 1, height: 2, backgroundColor: colors.border },
  stop: { flex: 1, alignItems: 'center', gap: space.sm, minHeight: 44 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors.ground, borderWidth: 2, borderColor: stone[300] },
  dotPassed: { backgroundColor: colors.ink, borderColor: colors.ink },
  dotOn: { backgroundColor: colors.ink, borderColor: colors.ink, boxShadow: `0 0 0 3px ${colors.ground}, 0 0 0 4.5px ${colors.ink}` },
  stopLabel: { fontFamily: fonts.regular, fontSize: 11, color: colors.inkSoft },
  exactLink: { alignSelf: 'flex-start', paddingVertical: space.xs },
  exactText: { ...text.strong, fontSize: 13, color: colors.ink, textDecorationLine: 'underline' },
  calendar: { marginTop: space.xs, paddingTop: space.md, borderTopWidth: 1, borderColor: colors.rule },
  calHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm },
  calTitle: { ...text.strong, color: colors.ink },
  calNav: { flexDirection: 'row', gap: space.sm },
  navBtn: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.35 },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontFamily: fonts.semibold, fontSize: 11, color: colors.inkSoft, paddingBottom: space.xs },
  cell: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  day: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dayToday: { borderWidth: 1.5, borderColor: colors.ink },
  dayOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  dayText: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  dayTextOn: { color: colors.ground },
  dayFuture: { color: stone[300] },
});
