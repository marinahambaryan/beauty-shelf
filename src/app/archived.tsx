import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyWords } from '@/components/empty-shelf';
import { Bottle } from '@/components/shelf';
import { Chips, LoadingState, Screen, TopBar } from '@/components/ui';
import { Text } from '@/components/text';
import { useUpdateItem } from '@/data/mutations';
import { useLibrary } from '@/data/queries';
import { archiveLine } from '@/domain/archive';
import { archiveReasonLabel, restorePatch, type ArchiveReason } from '@/domain/library';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { showToast } from '@/lib/toast';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { useToday } from '@/lib/use-today';
import { colors, space, text } from '@/theme/tokens';

type Filter = 'all' | ArchiveReason | 'none';

/**
 * Archived (D37): products you're done with that weren't used up. Nothing here is
 * deleted; open one to bring it back. Lent ones can come back from the list.
 */
export default function ArchivedScreen() {
  const library = useLibrary();
  const update = useUpdateItem();
  useToday();
  const [filter, setFilter] = useState<Filter>('all');
  const archived = useMemo(
    () => (library.data ?? []).filter((e) => e.archivedAt).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? '')),
    [library.data],
  );
  const reasons = useMemo(() => {
    const seen = new Map<Filter, number>();
    for (const e of archived) {
      const k: Filter = e.archiveReason ?? 'none';
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    return seen;
  }, [archived]);
  // Bringing the last one with a reason back takes that reason's chip away: show them all again.
  const current: Filter = reasons.size > 1 && filter !== 'all' && reasons.has(filter) ? filter : 'all';
  const shown = current === 'all' ? archived : archived.filter((e) => (e.archiveReason ?? 'none') === current);
  const label = (f: Filter) => (f === 'all' ? 'All' : f === 'none' ? 'No reason' : f === 'lent' ? 'Lent' : archiveReasonLabel[f]);

  useLeaveEmptyPage({ reads: [library], found: library.data !== undefined, what: 'Your archive', again: '/archived' });

  return (
    <Screen bottomInset>
      <TopBar onBack={() => goBack('/profile')} title="Archived" />
      {archived.length ? <Text style={styles.lead}>Products you put away without using them up. Nothing here is deleted; open one to bring it back.</Text> : null}
      {!library.data ? (
        <LoadingState label="Loading your archive" closes />
      ) : !archived.length ? (
        <EmptyWords title="Nothing archived" body="When something expires, doesn’t suit you or goes to a friend, archive it from its page (⋯)." />
      ) : (
        <>
          {reasons.size > 1 ? (
            <Chips
              scroll
              options={(['all', ...reasons.keys()] as Filter[]).map((f) => ({
                value: f,
                label: `${label(f)} · ${f === 'all' ? archived.length : reasons.get(f)}`,
              }))}
              value={current}
              onChange={setFilter}
              accessibilityLabel="Show"
            />
          ) : null}
          {update.isError ? <Text style={styles.error}>{toAppError(update.error).message}</Text> : null}
          <View>
            {shown.map((e) => (
              <View key={e.id} style={styles.row}>
                <Pressable
                  onPress={() => router.push({ pathname: '/item/[id]', params: { id: e.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={`${[e.brand, e.name, e.variant].filter(Boolean).join(', ')}. ${archiveLine(e)}`}
                  style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
                >
                  <View style={styles.thumb}>
                    <Bottle uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} scale={0.55} photoHeight={42} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.brand} numberOfLines={1}>
                      {[e.brand, e.variant].filter(Boolean).join(' · ')}
                    </Text>
                    <Text style={styles.name} numberOfLines={1}>
                      {e.name}
                    </Text>
                    <Text style={styles.line} numberOfLines={1}>
                      {archiveLine(e)}
                    </Text>
                  </View>
                </Pressable>
                {e.archiveReason === 'lent' ? (
                  <Pressable
                    disabled={update.isPending}
                    onPress={() =>
                      update.mutate({ id: e.id, version: e.version, patch: restorePatch('owned') }, { onSuccess: () => showToast('Back in Have') })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Got ${e.name} back`}
                    style={({ pressed }) => [styles.back, (pressed || (update.isPending && update.variables?.id === e.id)) && styles.pressed]}
                  >
                    <Text style={styles.backLabel}>Got it back</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  lead: { ...text.bodySm, color: colors.inkSoft, marginTop: -space.sm },
  error: { ...text.bodySm, color: colors.danger },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 72, borderBottomWidth: 1, borderColor: colors.rule },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  thumb: { width: 48, height: 48, borderRadius: 10, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  brand: { ...text.small, color: colors.inkSoft },
  name: { ...text.label, color: colors.ink },
  line: { ...text.small, color: colors.inkSoft, marginTop: 2 },
  back: { height: 44, paddingHorizontal: space.lg, borderRadius: 22, backgroundColor: colors.ink, justifyContent: 'center' },
  backLabel: { ...text.smallStrong, color: colors.ground },
  pressed: { opacity: 0.55 },
});
