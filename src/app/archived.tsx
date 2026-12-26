import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyWords } from '@/components/empty-shelf';
import { PageHead } from '@/components/page-head';
import { ProductLine, RowButton } from '@/components/product-line';
import { openItem } from '@/components/ProductRow';
import { LoadingState, Screen } from '@/components/ui';
import { Text } from '@/components/text';
import type { LibraryEntry } from '@/data/library';
import { useUpdateItem } from '@/data/mutations';
import { useLibrary } from '@/data/queries';
import { archiveLine } from '@/domain/archive';
import { restorePatch } from '@/domain/library';
import { toAppError } from '@/lib/errors';
import { showToast } from '@/lib/toast';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { useToday } from '@/lib/use-today';
import { colors, text } from '@/theme/tokens';

/**
 * Archived (D37): products you're done with that weren't used up. Nothing here is deleted; open
 * one to bring it back. Lent ones come first, since they're the ones coming home.
 */
export default function ArchivedScreen() {
  const library = useLibrary();
  const update = useUpdateItem();
  useToday();
  const { archived, lent, away } = useMemo(() => {
    const all = (library.data ?? []).filter((e) => e.archivedAt).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''));
    return { archived: all, lent: all.filter((e) => e.archiveReason === 'lent'), away: all.filter((e) => e.archiveReason !== 'lent') };
  }, [library.data]);
  const gotBack = (e: LibraryEntry) =>
    update.mutate({ id: e.id, version: e.version, patch: restorePatch('owned') }, { onSuccess: () => showToast('Back in Have'), onError: (err) => showToast(toAppError(err).message) });

  useLeaveEmptyPage({ reads: [library], found: library.data !== undefined, what: 'Your archive', again: '/archived' });

  const row = (e: LibraryEntry) => (
    <ProductLine
      key={e.id}
      product={e}
      sub={archiveLine(e)}
      onPress={() => openItem(e.id)}
      right={
        e.archiveReason === 'lent' ? (
          <RowButton label="Got it back" accessibilityLabel={`Got ${e.name} back`} onPress={() => gotBack(e)} busy={update.isPending && update.variables?.id === e.id} />
        ) : undefined
      }
    />
  );
  return (
    <Screen bottomInset>
      <PageHead title="Archived" back="/profile" />
      {!library.data ? (
        <LoadingState label="Loading your archive" closes />
      ) : !archived.length ? (
        <EmptyWords title="Nothing archived" body="When something expires, doesn’t suit you or goes to a friend, archive it from its page (⋯)." />
      ) : (
        <>
          {lent.length ? (
            <View>
              <Text style={styles.kicker} accessibilityRole="header">
                LENT
              </Text>
              {lent.map(row)}
            </View>
          ) : null}
          {away.length ? (
            <View>
              <Text style={styles.kicker} accessibilityRole="header">
                PUT AWAY
              </Text>
              {away.map(row)}
            </View>
          ) : null}
          <Text style={styles.lead}>Nothing here is deleted. Open one to bring it back.</Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kicker: { ...text.kicker, color: colors.inkSoft },
  lead: { ...text.bodySm, color: colors.inkSoft },
});
