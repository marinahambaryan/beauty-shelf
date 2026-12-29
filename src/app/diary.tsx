import { StyleSheet } from 'react-native';

import { Diary } from '@/components/diary';
import { EmptyWords } from '@/components/empty-shelf';
import { PageHead } from '@/components/page-head';
import { LoadingState, Screen } from '@/components/ui';
import { Text } from '@/components/text';
import { useDiary } from '@/data/queries';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { colors, text } from '@/theme/tokens';

/** As many as useRecentEvents asks for. */
const LATEST = 100;

/** History (D60, called Diary until the Journal came, D130): everything you did, newest first, by month. Opened from Profile. */
export default function DiaryScreen() {
  const { groups, library, events } = useDiary();

  // Its lines take the products' names from the library.
  useLeaveEmptyPage({
    reads: [events, library],
    found: events.data !== undefined && library.data !== undefined,
    what: 'Your history',
    again: '/diary',
  });

  return (
    <Screen bottomInset>
      <PageHead title="History" back="/profile" />
      {!events.data || !library.data ? (
        <LoadingState label="Loading your history" closes />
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
});
