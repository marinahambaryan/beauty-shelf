import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AddSheet } from '@/components/add-sheet';
import { useBottles } from '@/components/bottle-actions';
import { EmptyWords, PillButton } from '@/components/empty-shelf';
import { PageHead } from '@/components/page-head';
import { PickMenu } from '@/components/pick-menu';
import { ProductLine } from '@/components/product-line';
import { openItem } from '@/components/ProductRow';
import { SwipeRow } from '@/components/swipe-row';
import { Text, TEXT_GROWS_LITTLE } from '@/components/text';
import { LoadingState, Screen } from '@/components/ui';
import { WordFilter } from '@/components/word-filter';
import type { LibraryEntry } from '@/data/library';
import { useLibrary, useRoutineIds } from '@/data/queries';
import { asksForDate, CATEGORIES, categoryLabel, dateLabel, daysUntil, nameAndShade, type ProductCategory } from '@/domain/library';
import {
  isShown,
  PRODUCT_SORTS,
  productActions,
  productLine,
  productSortLabel,
  showLabel,
  SHOWS,
  sortProducts,
  yourProducts,
  type Show,
  type YourProduct,
} from '@/domain/products';
import type { SwipeKey } from '@/domain/swipe';
import { setProductsSort, useProductsSort } from '@/lib/products-sort';
import { markSwipeHintSeen, useSwipeHintSeen } from '@/lib/swipe-hint';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { useMore } from '@/lib/use-more';
import { useToday } from '@/lib/use-today';
import { colors, space, text } from '@/theme/tokens';

const NONE: Record<Show, { title: string; body: string }> = {
  all: { title: 'No products yet', body: 'Add what you have, what you want, or what you used up.' },
  open: { title: 'Nothing open', body: 'What you’re using shows here.' },
  spares: { title: 'No spares', body: 'A second one you haven’t opened yet waits here.' },
  want: { title: 'Nothing in Want yet', body: 'Save products you’d like to try, or to buy again.' },
  empties: { title: 'No empties yet', body: 'Finish a product and it lands here.' },
};

/**
 * All products (D127): everything you have, want or used up, one row each, with its dates. Sorted
 * and filtered here, so My shelf can stay a shelf. Swipe a row left for what you'd do next.
 */
export default function ProductsScreen() {
  const params = useLocalSearchParams<{ show?: string }>();
  const library = useLibrary();
  const routine = useRoutineIds();
  const bottles = useBottles();
  const sort = useProductsSort();
  const today = useToday();
  const [show, setShow] = useState<Show>(SHOWS.find((s) => s === params.show) ?? 'all');
  const [category, setCategory] = useState<ProductCategory | 'all'>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);

  const all = useMemo(() => yourProducts(library.data ?? [], routine), [library.data, routine]);
  const items = useMemo(
    () => sortProducts(all.filter((p) => isShown(p, show) && (category === 'all' || p.entry.category === category)), sort),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new day, new dates
    [all, show, category, sort, today],
  );
  // Only the categories you have something in.
  const categories = CATEGORIES.filter((c) => all.some((p) => p.entry.category === c));
  const more = useMore(`${show}:${category}:${sort}`, items.length);
  useLeaveEmptyPage({ reads: [library], found: library.data !== undefined, what: 'Your products', again: '/products' });

  // Shown once: a row slides a little to say there's something behind it.
  const hintSeen = useSwipeHintSeen();
  const peek = !hintSeen && items.length > 0;
  useEffect(() => {
    if (!peek) return;
    const t = setTimeout(markSwipeHintSeen, 2500);
    return () => clearTimeout(t);
  }, [peek]);

  const act = (p: YourProduct<LibraryEntry>, key: SwipeKey) => {
    setOpenRow(null);
    if (bottles.busy) return;
    if (key === 'usedUp') void bottles.usedUp(p.open[0] ?? p.entry);
    else if (key === 'openIt' && p.spares[0]) void bottles.openSpare(p.spares[0]);
    else if (key === 'want') void bottles.addToWant(p.entry);
    else if (key === 'gotIt') bottles.gotIt(p.entry);
    else if (key === 'removeFromWant') bottles.takeOutOfWant(p.entry);
  };

  return (
    <Screen bottomInset onScroll={more.onScroll} onContentSizeChange={more.onContentSizeChange} contentStyle={styles.page}>
      <PageHead title="All products" back="/profile" onAdd={() => setAddOpen(true)} />
      {!library.data ? (
        <LoadingState label="Loading your products" closes />
      ) : (
        <>
          <WordFilter
            label="Show"
            options={SHOWS.map((s) => ({ value: s, label: showLabel[s] }))}
            value={show}
            onChange={(s) => {
              setShow(s);
              setOpenRow(null);
            }}
          />
          {all.length ? (
            <View style={styles.menus}>
              <PickMenu title="Sort by" icon="sort" options={PRODUCT_SORTS.map((s) => ({ value: s, label: productSortLabel[s] }))} value={sort} onChange={setProductsSort} />
              {categories.length > 1 ? (
                <PickMenu
                  title="Category"
                  options={[{ value: 'all' as const, label: 'All categories' }, ...categories.map((c) => ({ value: c, label: categoryLabel[c] }))]}
                  value={category}
                  onChange={setCategory}
                />
              ) : null}
            </View>
          ) : null}
          {!items.length ? (
            <EmptyWords
              title={category === 'all' ? NONE[show].title : `Nothing in ${categoryLabel[category]}`}
              body={category === 'all' ? NONE[show].body : 'Choose another category to see the rest.'}
              action={show === 'all' && category === 'all' ? <PillButton label="Find products" onPress={() => router.navigate('/search')} /> : undefined}
            />
          ) : (
            <View>
              {items.slice(0, more.count).map((p, i) => {
                const actions = productActions(p);
                return (
                  <SwipeRow
                    key={p.key}
                    actions={actions}
                    open={openRow === p.key}
                    onOpenChange={(open) => setOpenRow(open ? p.key : null)}
                    onAction={(key) => act(p, key)}
                    peek={peek && i === 0}
                  >
                    <ProductLine
                      product={p.entry}
                      sub={productLine(p)}
                      onPress={() => openItem(p.entry.id)}
                      actions={actions}
                      onAction={(key) => act(p, key as SwipeKey)}
                      right={sort === 'rating' ? <Rated rating={p.entry.rating} /> : <Expiry product={p} />}
                    />
                  </SwipeRow>
                );
              })}
            </View>
          )}
        </>
      )}
      <AddSheet visible={addOpen} onClose={() => setAddOpen(false)} />
      {bottles.sheet}
    </Screen>
  );
}

function Rated({ rating }: { rating: number | null }) {
  return <Text style={styles.year}>{rating ? `${rating} of 5` : 'Not rated'}</Text>;
}

/** When it passes its date; for an open one without, a way to add it. */
function Expiry({ product: p }: { product: YourProduct<LibraryEntry> }) {
  if (p.expires) {
    const [day, month, year] = dateLabel(p.expires.on).split(' ');
    const past = daysUntil(p.expires.on) < 0;
    return (
      <View style={styles.date} accessible accessibilityLabel={`${past ? 'Past its date since' : 'Best before'} ${dateLabel(p.expires.on)}`}>
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.day}>{`${day} ${month}`}</Text>
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.year}>
          {past ? 'past its date' : year}
        </Text>
      </View>
    );
  }
  const open = p.open[0];
  if (!open || !asksForDate(open.category)) return null;
  return (
    <Pressable
      onPress={() => openItem(open.id)}
      accessibilityRole="button"
      accessibilityLabel={`Add a date for ${nameAndShade(open)}`}
      hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.add}>
        Add date
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md },
  menus: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, marginTop: -space.sm },
  date: { alignItems: 'flex-end' },
  day: { ...text.strongSm, color: colors.ink },
  year: { ...text.small, color: colors.inkSoft },
  add: { ...text.strongSm, color: colors.ink, textDecorationLine: 'underline' },
  pressed: { opacity: 0.55 },
});
