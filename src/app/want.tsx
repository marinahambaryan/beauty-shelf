import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AddSheet } from '@/components/add-sheet';
import { useBottles } from '@/components/bottle-actions';
import { EmptyWords, PillButton } from '@/components/empty-shelf';
import { PageHead } from '@/components/page-head';
import { ProductLine, RowButton } from '@/components/product-line';
import { openItem } from '@/components/ProductRow';
import { Text } from '@/components/text';
import { LoadingState, Screen } from '@/components/ui';
import type { LibraryEntry } from '@/data/library';
import { useLibrary, useRoutineIds } from '@/data/queries';
import { dateLabel, nameAndShade, todayISO } from '@/domain/library';
import { onYourList } from '@/domain/places';
import { emptiesLabel, yourProducts, type YourProduct } from '@/domain/products';
import { arrivedOn } from '@/domain/profile';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { useToday } from '@/lib/use-today';
import { router } from 'expo-router';
import { colors, space, text } from '@/theme/tokens';

/** The day it went on your list. */
const since = (p: YourProduct<LibraryEntry>) =>
  [p.entry, ...p.open, ...p.spares].filter(onYourList).map((e) => arrivedOn(e, 'wishlist')).sort().pop() ?? arrivedOn(p.entry, 'wishlist');

function lineOf(p: YourProduct<LibraryEntry>): string {
  if (p.open.length) return `You’re using ${p.open.length === 1 ? 'one' : p.open.length}${p.spares.length ? `, and have ${p.spares.length === 1 ? 'a spare' : `${p.spares.length} spares`}` : ''}`;
  if (p.spares.length) return p.spares.length === 1 ? 'You have a spare' : `You have ${p.spares.length} spares`;
  if (p.empties) return emptiesLabel(p.empties);
  const day = todayISO(new Date(since(p)));
  return day === todayISO() ? 'Added today' : `Added ${dateLabel(day)}`;
}

/** Want (D127): what you'd like to buy, with "Got it" on each. */
export default function WantScreen() {
  const library = useLibrary();
  const routine = useRoutineIds();
  const bottles = useBottles();
  const [addOpen, setAddOpen] = useState(false);
  useToday();
  const items = useMemo(
    () => yourProducts(library.data ?? [], routine).filter((p) => p.wanted).sort((a, b) => since(b).localeCompare(since(a))),
    [library.data, routine],
  );
  useLeaveEmptyPage({ reads: [library], found: library.data !== undefined, what: 'Want', again: '/want' });

  return (
    <Screen bottomInset>
      <PageHead title="Want" back="/" onAdd={() => setAddOpen(true)} />
      {!library.data ? (
        <LoadingState label="Loading what you want" closes />
      ) : !items.length ? (
        <EmptyWords title="Nothing in Want yet" body="Save products you’d like to try, or to buy again." action={<PillButton label="Find products" onPress={() => router.navigate('/search')} />} />
      ) : (
        <View>
          <Text style={styles.lead}>{`${items.length} to buy`}</Text>
          {items.map((p) => (
            <ProductLine
              key={p.key}
              product={p.entry}
              sub={lineOf(p)}
              onPress={() => openItem(p.entry.id)}
              right={<RowButton label="Got it" onPress={() => bottles.gotIt(p.entry)} busy={bottles.busy} accessibilityLabel={`Got ${nameAndShade(p.entry)}`} />}
            />
          ))}
        </View>
      )}
      <AddSheet visible={addOpen} onClose={() => setAddOpen(false)} to="wishlist" />
      {bottles.sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  lead: { ...text.bodySm, color: colors.inkSoft, marginTop: -space.sm },
});
