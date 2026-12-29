import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AddSheet } from '@/components/add-sheet';
import { SheetProduct } from '@/components/ask-sheet';
import { EmptyWords } from '@/components/empty-shelf';
import { PageHead } from '@/components/page-head';
import { openItem } from '@/components/ProductRow';
import { Sheet } from '@/components/sheet';
import { Bottle, Glass } from '@/components/shelf';
import { Text, TEXT_GROWS_LITTLE } from '@/components/text';
import { Button, LoadingState, Screen } from '@/components/ui';
import type { LibraryEntry } from '@/data/library';
import { undoneMessage, useUndoLeftHave } from '@/data/mutations';
import { useEmpties } from '@/data/queries';
import { emptiesByMonth, lastedLabel, ordinal, type Empty } from '@/domain/empties';
import { monthTitle } from '@/domain/events';
import { dateLabel, todayISO } from '@/domain/library';
import { sameAs } from '@/domain/my-shelf';
import { toAppError } from '@/lib/errors';
import { showToast } from '@/lib/toast';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { useMore } from '@/lib/use-more';
import { useToday } from '@/lib/use-today';
import { colors, space, text } from '@/theme/tokens';

type One = Empty<LibraryEntry>;
const A_LEDGE = 3;
const PHOTO = 104;

const short = (iso: string) => dateLabel(iso).replace(` ${todayISO().slice(0, 4)}`, '');
const under = (e: One) => (e.days ? `lasted ${lastedLabel(e.days)}` : e.usedUpOn ? `used up ${short(e.usedUpOn)}` : 'no date');

/**
 * Empties (D127): each one you used up, by month, with how long it lasted. A product you finished
 * twice stands here twice. With `of`, only that product's.
 */
export default function EmptiesScreen() {
  const { of } = useLocalSearchParams<{ of?: string }>();
  const { empties, library, events } = useEmpties();
  const [addOpen, setAddOpen] = useState(false);
  const [shown, setShown] = useState<One | null>(null);
  const undo = useUndoLeftHave();
  useToday();
  const product = of ? library.data?.find((e) => e.id === of) : undefined;
  const items = useMemo(() => {
    if (!product) return empties;
    const ids = new Set(sameAs(library.data ?? [], product).map((e) => e.id));
    return empties.filter((e) => ids.has(e.entry.id));
  }, [empties, library.data, product]);
  const more = useMore(`empties:${of ?? ''}`, items.length);
  // How many there are each month, also of those further down that aren't drawn yet.
  const months = useMemo(() => {
    const total = new Map(emptiesByMonth(items).map((m) => [m.month, m.items.length]));
    return emptiesByMonth(items.slice(0, more.count)).map((m) => ({ ...m, total: total.get(m.month) ?? 0 }));
  }, [items, more.count]);

  const loaded = library.data !== undefined && events.data !== undefined;
  useLeaveEmptyPage({ reads: [library, events], found: loaded, what: 'Empties', again: '/empties' });

  const putBack = (e: One) => {
    // The one before it, if there was one, gives back its date.
    const previous = empties.find((x) => x.entry.id === e.entry.id && x.key !== e.key);
    undo.mutateAsync({ before: { ...e.entry, finishedAt: previous?.usedUpOn ?? null, usageStatus: e.entry.openedOn ? 'using' : null }, version: e.entry.version, did: 'usedUp', spots: [] }).then(
      (r) => showToast(undoneMessage(r)),
      (err: unknown) => showToast(toAppError(err).message),
    );
  };
  const earlier = shown ? empties.filter((x) => x.nth === shown.nth - 1 && sameAs(library.data ?? [], shown.entry).some((s) => s.id === x.entry.id))[0] : undefined;

  return (
    <Screen bottomInset onScroll={more.onScroll} onContentSizeChange={more.onContentSizeChange}>
      <PageHead title="Empties" back="/" onAdd={product ? undefined : () => setAddOpen(true)} />
      {product ? <Text style={styles.lead}>{[product.brand, product.name, product.variant].filter(Boolean).join(' · ')}</Text> : null}
      {!loaded ? (
        <LoadingState label="Loading your empties" closes />
      ) : !items.length ? (
        <EmptyWords title="No empties yet" body="Finish a product and it lands here, with the day you used it up and how long it lasted." />
      ) : (
        months.map(({ month, items: those, total }) => (
          <View key={month}>
            <View style={styles.head}>
              <Text style={styles.month} accessibilityRole="header">
                {month ? monthTitle(month) : 'Some time ago'}
              </Text>
              <Text style={styles.count}>{total}</Text>
            </View>
            {ledges(those).map((ledge) => (
              <View key={ledge[0]?.key} style={styles.ledge}>
                <View style={styles.row}>
                  {ledge.map((e) => (
                    <Pressable
                      key={e.key}
                      onPress={() => setShown(e)}
                      accessibilityRole="button"
                      accessibilityLabel={`${[e.entry.brand, e.entry.name, e.entry.variant].filter(Boolean).join(', ')}. Your ${ordinal(e.nth)}, ${under(e)}`}
                      style={({ pressed }) => [styles.column, styles.faded, pressed && styles.pressed]}
                    >
                      <Bottle uri={e.entry.imageUrl} own={e.entry.ownPhoto} category={e.entry.category} name={e.entry.name} sub={e.entry.variant} photoHeight={PHOTO} />
                    </Pressable>
                  ))}
                </View>
                <Glass />
                <View style={[styles.row, styles.captions]} accessible={false} importantForAccessibility="no-hide-descendants">
                  {ledge.map((e) => (
                    <View key={e.key} style={styles.words}>
                      {/* With `of`, the name is at the top. */}
                      {product ? null : (
                        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.name} numberOfLines={2}>
                          {e.entry.name}
                        </Text>
                      )}
                      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={product ? styles.name : styles.under}>{`Your ${ordinal(e.nth)}`}</Text>
                      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.under} numberOfLines={1}>
                        {under(e)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        ))
      )}
      <AddSheet visible={addOpen} onClose={() => setAddOpen(false)} to="finished" />
      <Sheet visible={shown !== null} onClose={() => setShown(null)}>
        {(close) =>
          shown ? (
            <View>
              <SheetProduct entry={shown.entry} />
              <Text style={styles.sheetTitle} accessibilityRole="header">{`Your ${ordinal(shown.nth)}`}</Text>
              <Text style={styles.sheetSub}>
                {shown.usedUpOn ? `Used up ${shown.usedUpOn === todayISO() ? 'today' : short(shown.usedUpOn)}${shown.days ? `, after ${lastedLabel(shown.days)}` : ''}` : 'Used up'}
              </Text>
              <Fact label="Opened" value={shown.openedOn ? dateLabel(shown.openedOn) : 'Not known'} />
              <Fact label="Used up" value={shown.usedUpOn ? dateLabel(shown.usedUpOn) : 'Not known'} />
              {earlier?.days ? <Fact label={`Your ${ordinal(earlier.nth)} lasted`} value={lastedLabel(earlier.days)} /> : null}
              <View style={styles.buttons}>
                <Button label="See the product" onPress={() => close(() => (of ? router.back() : openItem(shown.entry.id)))} />
                {shown.canPutBack ? <Button label="Not used up? Put it back" variant="secondary" loading={undo.isPending} onPress={() => close(() => putBack(shown))} accessibilityHint="Moves it back to Have" /> : null}
              </View>
            </View>
          ) : null
        }
      </Sheet>
    </Screen>
  );
}

const ledges = (items: readonly One[]) => Array.from({ length: Math.ceil(items.length / A_LEDGE) }, (_, i) => items.slice(i * A_LEDGE, (i + 1) * A_LEDGE));

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { ...text.bodySm, color: colors.inkSoft, marginTop: -space.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { ...text.section, color: colors.ink },
  count: { ...text.caption, color: colors.inkSoft },
  ledge: { marginTop: space.md },
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  captions: { alignItems: 'flex-start' },
  column: { width: `${100 / A_LEDGE}%`, alignItems: 'center' },
  faded: { opacity: 0.6 },
  words: { width: `${100 / A_LEDGE}%`, alignItems: 'center', paddingHorizontal: 4, paddingTop: space.xs },
  name: { ...text.smallStrong, color: colors.ink, textAlign: 'center' },
  under: { ...text.small, color: colors.inkSoft },
  pressed: { opacity: 0.35 },
  sheetTitle: { ...text.subheading, color: colors.ink },
  sheetSub: { ...text.bodySm, color: colors.inkSoft, marginBottom: space.sm },
  fact: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 52, borderBottomWidth: 1, borderColor: colors.rule },
  factLabel: { ...text.body, color: colors.inkSoft },
  factValue: { ...text.strong, color: colors.ink },
  buttons: { gap: space.sm, marginTop: space.lg },
});
