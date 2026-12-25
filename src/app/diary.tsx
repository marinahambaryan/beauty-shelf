import { useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { Diary } from '@/components/diary';
import { EmptyWords } from '@/components/empty-shelf';
import { LoadingState, Screen, TopBar } from '@/components/ui';
import { Text } from '@/components/text';
import { useLibrary, useRecentEvents } from '@/data/queries';
import { whichShade } from '@/domain/attention';
import { diaryGroups } from '@/domain/events';
import { goBack } from '@/lib/navigation';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { useToday } from '@/lib/use-today';
import { colors, space, text } from '@/theme/tokens';

/**
 * The Diary (D60): everything you did, newest first, as the same list Home used to show.
 * Opened from Profile's menu.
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

  // Its lines take the products' names from the library.
  useLeaveEmptyPage({
    reads: [events, library],
    found: events.data !== undefined && library.data !== undefined,
    what: 'Your diary',
    again: '/diary',
  });

  return (
    <Screen bottomInset>
      <TopBar onBack={() => goBack('/profile')} title="Diary" />
      {events.data?.length ? <Text style={styles.lead}>Everything you did, newest first</Text> : null}
      {!events.data || !library.data ? (
        <LoadingState label="Loading your diary" closes />
      ) : !events.data.length ? (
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
