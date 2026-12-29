import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useBottles } from '@/components/bottle-actions';
import { EmptyWords } from '@/components/empty-shelf';
import { PageHead } from '@/components/page-head';
import { openItem } from '@/components/ProductRow';
import { Bottle } from '@/components/shelf';
import { Text, TEXT_GROWS_LITTLE } from '@/components/text';
import { LoadingState, Screen } from '@/components/ui';
import { useLibrary, useShelf } from '@/data/queries';
import { nameAndShade } from '@/domain/library';
import { spareCount, spareLine, splitHave } from '@/domain/my-shelf';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { useToday } from '@/lib/use-today';
import { colors, fonts, space, text } from '@/theme/tokens';

/** The Spares drawer, open (D126): what you have but haven't opened, with "Open it" on each. */
export default function SparesScreen() {
  const library = useLibrary();
  const shelf = useShelf();
  const bottles = useBottles();
  useToday();
  const groups = useMemo(() => {
    const routine = new Set((shelf.shelf?.items ?? []).flatMap((i) => (i.libraryItemId ? [i.libraryItemId] : [])));
    return splitHave(library.data ?? [], routine).spares;
  }, [library.data, shelf.shelf]);
  const total = spareCount(groups);
  const loaded = library.data !== undefined && shelf.data !== undefined;

  useLeaveEmptyPage({ reads: [library, shelf], found: loaded, what: 'Your spares', again: '/spares' });

  return (
    <Screen bottomInset>
      <PageHead title="Spares" back="/" />
      {!loaded ? (
        <LoadingState label="Loading your spares" closes />
      ) : !groups.length ? (
        <EmptyWords title="The drawer is empty" body="A second one of a product you have waits here until you open it. To add one, open the product and tap I got another one." />
      ) : (
        <>
          <Text style={styles.lead}>{`${total}, not opened yet`}</Text>
          <View>
            {groups.map(({ key, items }) => {
              const e = items[0];
              if (!e) return null;
              return (
                <View key={key} style={styles.row}>
                  <Pressable
                    onPress={() => openItem(e.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${[e.brand, e.name, e.variant].filter(Boolean).join(', ')}. ${items.length > 1 ? `${items.length} spares. ` : ''}${spareLine(e)}`}
                    style={({ pressed }) => [styles.main, pressed && styles.pressed]}
                  >
                    <View style={styles.thumb}>
                      <Bottle uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} scale={0.55} photoHeight={50} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.brand} numberOfLines={1}>
                        {[e.brand, e.variant].filter(Boolean).join(' · ')}
                      </Text>
                      <View style={styles.nameRow}>
                        <Text style={styles.name} numberOfLines={1}>
                          {e.name}
                        </Text>
                        {items.length > 1 ? (
                          <View style={styles.times}>
                            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.timesLabel}>{`×${items.length}`}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.line} numberOfLines={1}>
                        {spareLine(e)}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    onPress={() => void bottles.openSpare(e)}
                    disabled={bottles.busy}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${nameAndShade(e)}`}
                    accessibilityState={{ busy: bottles.busy }}
                    style={({ pressed }) => [styles.open, (pressed || bottles.busy) && styles.pressed]}
                  >
                    <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.openLabel}>
                      Open it
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </>
      )}
      {bottles.sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  lead: { ...text.bodySm, color: colors.inkSoft, marginTop: -space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 80, borderBottomWidth: 1, borderColor: colors.rule },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  thumb: { width: 56, height: 60, borderRadius: 10, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  brand: { ...text.small, color: colors.inkSoft },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { ...text.label, color: colors.ink, flexShrink: 1 },
  line: { ...text.small, color: colors.inkSoft, marginTop: 2 },
  times: { height: 20, paddingHorizontal: 7, borderRadius: 10, backgroundColor: colors.ink, justifyContent: 'center' },
  timesLabel: { fontFamily: fonts.bold, fontSize: 11, color: colors.ground },
  open: { height: 44, paddingHorizontal: space.lg, borderRadius: 22, borderWidth: 1.5, borderColor: colors.ink, justifyContent: 'center' },
  openLabel: { ...text.strongSm, color: colors.ink },
  pressed: { opacity: 0.55 },
});
