import { useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { Diary } from '@/components/diary';
import { EmptyWords } from '@/components/empty-shelf';
import { ErrorState, LoadingState, Screen, TopBar } from '@/components/ui';
import { Text } from '@/components/text';
import { useLibrary, useRecentEvents } from '@/data/queries';
import { whichShade } from '@/domain/attention';
import { diaryGroups } from '@/domain/events';
import { markDiarySeen } from '@/lib/diary-seen';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { useToday } from '@/lib/use-today';
import { colors, space, text } from '@/theme/tokens';

/**
 * The Diary (D60): everything you did, newest first, as the same list Home used to show.
 * Opened from the clock button on Profile; opening it clears that button's dot.
 */
/** As many as useRecentEvents asks for. */
const LATEST = 100;

export default function DiaryScreen() {
  const library = useLibrary();
  const events = useRecentEvents();
  const today = useToday();
  const groups = useMemo(
    () =>
      diaryGroups(
        events.data ?? [],
        new Map((library.data ?? []).map((e) => [e.id, { name: e.name, shade: whichShade(e, library.data ?? []), imageUrl: e.imageUrl, category: e.category }])),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- worked out from today's date inside
    [events.data, library.data, today],
  );
  const latest = events.data?.[0]?.at;
  useEffect(() => {
    if (latest) markDiarySeen(latest);
  }, [latest]);

  return (
    <Screen bottomInset>
      <TopBar onBack={() => goBack('/profile')} title="Diary" />
      {events.data?.length ? <Text style={styles.lead}>Everything you did, newest first</Text> : null}
      {events.isPending || library.isPending ? (
        <LoadingState label="Loading your diary" />
      ) : events.isLoadingError ? (
        <ErrorState message={toAppError(events.error).message} onRetry={() => events.refetch()} />
      ) : library.isLoadingError ? (
        // Its lines take the products' names from here.
        <ErrorState message={toAppError(library.error).message} onRetry={() => library.refetch()} />
      ) : !events.data?.length ? (
        <EmptyWords title="Nothing here yet" body="Add, open or finish a product and it shows up here." />
      ) : (
        <>
          <Diary groups={groups} />
          {events.data.length >= LATEST ? <Text style={styles.end}>{`This shows your latest ${LATEST}.`}</Text> : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  end: { ...text.caption, color: colors.inkSoft, textAlign: 'center' },
  lead: { ...text.bodySm, color: colors.inkSoft, marginTop: -space.sm },
});
