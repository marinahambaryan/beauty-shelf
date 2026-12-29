import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AddToJournal } from '@/components/journal-add';
import { JournalCalendar } from '@/components/journal-calendar';
import { JournalDay } from '@/components/journal-day';
import { PenPlus } from '@/components/pen';
import { Text, TEXT_GROWS_LITTLE } from '@/components/text';
import { ErrorState, LoadingState, Screen } from '@/components/ui';
import { useClearDeletedPhotos, useJournalMonths } from '@/data/journal-queries';
import { useLibrary } from '@/data/queries';
import { addMonths, addTitle, dayAfterMoving, dayTitle, monthOf, monthsShown, type Shown } from '@/domain/journal';
import { didntLoad } from '@/lib/empty-page';
import { useToday } from '@/lib/use-today';
import { colors, fonts, space, text, touchTarget } from '@/theme/tokens';

/** The Journal (D130): your days, with photos of you and what you used. Only you can see it. */
export default function JournalScreen() {
  const today = useToday();
  // Null is today, also after midnight.
  const [picked, setPicked] = useState<string | null>(null);
  const [shown, setShown] = useState<Shown>('week');
  const [adding, setAdding] = useState(false);
  const day = picked ?? today;
  const months = monthsShown(day, shown);
  // The month before too: it's one swipe away, and you land on its last day with something saved.
  const { days, reads } = useJournalMonths([...new Set([addMonths(monthOf(day), -1), ...months])]);
  const library = useLibrary();
  useClearDeletedPhotos();

  const choose = (next: string) => setPicked(next === today ? null : next);
  const move = (by: 1 | -1) => {
    const next = dayAfterMoving(day, by, shown, today, (d) => days.has(d));
    if (!next) return false;
    choose(next);
    return true;
  };

  const { title, date } = dayTitle(day, today);
  const entries = days.get(day) ?? [];
  const missing = months.map((m) => reads.get(m)!).filter((r) => r.data === undefined);
  const failed = missing.find((r) => r.isLoadingError);
  // Without the products, an entry would say it has none.
  const ready = reads.get(monthOf(day))!.data !== undefined && library.data !== undefined;

  return (
    <View style={styles.page}>
      <Screen contentStyle={styles.content}>
        {/* The tab says where you are; a screen reader still needs a heading. */}
        <Text style={styles.heading} accessibilityRole="header">
          Journal
        </Text>
        <JournalCalendar
          day={day}
          today={today}
          shown={shown}
          days={days}
          onDay={(d) => {
            choose(d);
            setShown('week');
          }}
          onShown={setShown}
          onMove={move}
        />
        <View style={styles.dayHead}>
          <Text style={styles.dayWords} accessibilityRole="header">
            <Text style={styles.dayTitle}>{title}</Text>
            {date ? <Text style={styles.date}>{`  ${date}`}</Text> : null}
          </Text>
          {picked ? (
            <Pressable onPress={() => setPicked(null)} accessibilityRole="button" style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
              <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.backLabel}>Back to today</Text>
            </Pressable>
          ) : null}
          {ready && entries.length ? (
            <Pressable onPress={() => setAdding(true)} accessibilityRole="button" accessibilityLabel={addTitle(day, today)} style={({ pressed }) => [styles.smallPlus, pressed && styles.pressed]}>
              <PenPlus size={42} small />
            </Pressable>
          ) : null}
        </View>
        {failed || library.isLoadingError ? (
          <ErrorState
            message={didntLoad('Your Journal', failed?.error ?? library.error)}
            onRetry={() => {
              for (const r of missing) void r.refetch();
              if (library.isLoadingError) void library.refetch();
            }}
          />
        ) : !ready ? (
          <LoadingState label="Loading your Journal" />
        ) : entries.length ? (
          <JournalDay entries={entries} />
        ) : (
          <View style={styles.empty}>
            <Pressable onPress={() => setAdding(true)} accessibilityRole="button" accessibilityLabel={addTitle(day, today)} style={({ pressed }) => pressed && styles.pressed}>
              <PenPlus size={175} />
            </Pressable>
          </View>
        )}
      </Screen>
      <AddToJournal day={day} visible={adding} onClose={() => setAdding(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  // As tall as the screen at least, so the plus can stand in the middle of what's free.
  content: { flexGrow: 1, gap: 0 },
  heading: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', color: 'transparent' },
  dayHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', minHeight: touchTarget, marginTop: 14, columnGap: 14 },
  dayWords: { flexGrow: 1 },
  dayTitle: { ...text.subheading, fontFamily: fonts.bold, color: colors.ink },
  date: { ...text.bodySm, color: colors.inkSoft },
  back: { minHeight: touchTarget, justifyContent: 'center' },
  backLabel: { ...text.strongSm, color: colors.ink, textDecorationLine: 'underline' },
  smallPlus: { width: touchTarget, height: touchTarget, alignItems: 'center', justifyContent: 'center' },
  empty: { flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center', paddingBottom: space.sm },
  pressed: { opacity: 0.55 },
});
