import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CatalogSearchResult } from '@/data/catalog';
import type { LibraryEntry } from '@/data/library';
import { useAddVariant } from '@/data/mutations';
import { useCatalogSearch, useLibrary, useTopRated } from '@/data/queries';
import type { TopRated } from '@/data/reviews';
import { CATEGORIES, categoryLabel, ownershipLabel, type ProductCategory } from '@/domain/library';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { useRecentSearches } from '@/lib/recent-searches';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { Icon } from './icons';
import { Bottle } from './shelf';
import { AppText, Chips, ErrorState, LoadingState, Notice, Screen, TextAction, TopBar } from './ui';

/** The categories Search lets you browse, with what each holds. */
const BROWSE: readonly { category: ProductCategory; hint: string }[] = [
  { category: 'skincare', hint: 'Cleansers, serums, SPF' },
  { category: 'makeup', hint: 'Face, eyes, lips' },
  { category: 'fragrance', hint: 'Perfume, mists' },
  { category: 'haircare', hint: 'Shampoo, oils' },
  { category: 'body', hint: 'Lotions, scrubs' },
  { category: 'tools', hint: 'Brushes, sponges' },
];

const BAR_HEIGHT = 52;
/** The floating tab bar: 48 pt buttons plus its padding (components/app-tabs.tsx). */
const TAB_BAR_HEIGHT = 60;

const webNoOutline = process.env.EXPO_OS === 'web' ? ({ outlineStyle: 'none' } as unknown as ViewStyle) : null;

/**
 * Search the catalogue and add what you find: the Search tab, and the Add product page.
 * The search bar sits at the bottom, in reach of your thumb, and rides up with the
 * keyboard. Idle, the page offers recent searches, categories to browse and the
 * best-rated products. Searching lists brands, then products; + adds one to Have,
 * and anything already in your library shows where it is instead.
 */
export function CatalogSearch({ modal = false }: { modal?: boolean }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ProductCategory | null>(null);
  const [focused, setFocused] = useState(modal);
  const settled = useDebouncedValue(query.trim(), 250);
  const showResults = query.trim() !== '' || category !== null;
  const search = useCatalogSearch(settled, category, showResults);
  const library = useLibrary();
  const topRated = useTopRated();
  const { recent, remember, clear } = useRecentSearches();
  const results = useMemo(() => (showResults ? (search.data ?? []) : []), [search.data, showResults]);
  const typing = query.trim() !== settled;

  // Which catalogue products are already in the library, and how.
  const inLibrary = useMemo(() => {
    const byProduct = new Map<string, LibraryEntry>();
    for (const e of library.data ?? []) if (e.productId && !byProduct.has(e.productId)) byProduct.set(e.productId, e);
    return byProduct;
  }, [library.data]);

  // Brands whose name matches what you typed, with how many of their products came up.
  const brands = useMemo(() => {
    const q = settled.toLowerCase();
    if (!q) return [];
    const counts = new Map<string, number>();
    for (const r of results) if (r.brand.toLowerCase().includes(q)) counts.set(r.brand, (counts.get(r.brand) ?? 0) + 1);
    return [...counts].filter(([b]) => b.toLowerCase() !== q).slice(0, 3);
  }, [results, settled]);

  const addManually = () => router.push({ pathname: '/add/manual', params: query.trim() ? { name: query.trim() } : {} });
  const addFromLink = () => router.push('/add/link');
  const quickAdd = useAddVariant();
  // + adds a single-shade product straight away to Have; with shades or sizes, pick one first.
  const add = (r: CatalogSearchResult) => {
    if (settled) remember(settled);
    if (r.defaultVariantId) quickAdd.mutate({ variantId: r.defaultVariantId, status: 'owned', notes: null });
    else router.push({ pathname: '/add/[productId]', params: { productId: r.productId } });
  };
  const open = (productId: string) => {
    if (settled) remember(settled);
    const existing = inLibrary.get(productId);
    if (existing) router.push({ pathname: '/item/[id]', params: { id: existing.id } });
    else router.push({ pathname: '/add/[productId]', params: { productId } });
  };
  const browse = (c: ProductCategory) => {
    Keyboard.dismiss();
    setCategory(c);
  };
  const cancel = () => {
    setQuery('');
    setCategory(null);
    input.current?.blur();
    Keyboard.dismiss();
  };

  // Above the tab bar; above the keyboard while typing; above the home indicator in the Add page.
  const barBottom =
    keyboard > 0
      ? keyboard + space.sm
      : modal
        ? insets.bottom + space.md
        : Math.max(insets.bottom, space.lg) + space.sm + TAB_BAR_HEIGHT + space.md;
  const showCancel = focused || showResults;

  return (
    <View style={styles.root}>
      <Screen
        bottomInset={modal}
        contentStyle={{ paddingBottom: barBottom + BAR_HEIGHT + space.xxl }}
      >
        {modal ? <TopBar onBack={() => goBack()} icon="close" backLabel="Close" title="Add product" /> : null}

        {!showResults ? (
          <>
            {modal ? null : (
              <AppText variant="title" accessibilityRole="header">
                Search
              </AppText>
            )}

            {recent.length ? (
              <View style={styles.group}>
                <View style={styles.kickerRow}>
                  <Text style={styles.kicker} accessibilityRole="header">
                    RECENT
                  </Text>
                  <TextAction label="Clear" onPress={clear} />
                </View>
                <View style={styles.recentChips}>
                  {recent.map((q) => (
                    <Pressable
                      key={q}
                      onPress={() => setQuery(q)}
                      accessibilityRole="button"
                      accessibilityLabel={`Search for ${q}`}
                      style={({ pressed }) => [styles.recentChip, pressed && styles.pressed]}
                    >
                      <Icon name="clock" size={14} color={colors.inkSoft} strokeWidth={2} />
                      <Text style={styles.recentLabel} numberOfLines={1}>
                        {q}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.group}>
              <Text style={styles.kicker} accessibilityRole="header">
                BROWSE
              </Text>
              <View style={styles.browseGrid}>
                {BROWSE.map((b) => (
                  <Pressable
                    key={b.category}
                    onPress={() => browse(b.category)}
                    accessibilityRole="button"
                    accessibilityLabel={`Browse ${categoryLabel[b.category]}: ${b.hint}`}
                    style={({ pressed }) => [styles.browseTile, pressed && styles.pressed]}
                  >
                    <Text style={styles.browseName}>{categoryLabel[b.category]}</Text>
                    <Text style={styles.browseHint} numberOfLines={1}>
                      {b.hint}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {topRated.data?.length ? (
              <View style={styles.group}>
                <Text style={styles.kicker} accessibilityRole="header">
                  TOP RATED
                </Text>
                {topRated.data.map((p) => (
                  <TopRatedRow key={p.productId} product={p} existing={inLibrary.get(p.productId)} onPress={() => open(p.productId)} />
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <>
            <Chips
              scroll
              options={CATEGORIES.map((c) => ({ value: c, label: categoryLabel[c] }))}
              value={category}
              onChange={setCategory}
              onClear={() => setCategory(null)}
              accessibilityLabel="Category"
            />

            {search.isPending || (typing && !results.length) ? (
              <LoadingState label="Searching the catalogue" />
            ) : search.isError ? (
              <ErrorState message={toAppError(search.error).message} onRetry={() => search.refetch()} />
            ) : results.length === 0 ? (
              <View style={styles.noResults}>
                <Text style={styles.noResultsTitle} accessibilityRole="header">
                  {settled ? `No results for “${settled}”` : `Nothing in ${category ? categoryLabel[category] : 'the catalogue'} yet`}
                </Text>
                <Text style={styles.noResultsBody}>It’s not in Beauty Shelf yet. Add it from a shop’s page, or yourself.</Text>
                <AddElsewhere onLink={addFromLink} onManual={addManually} />
              </View>
            ) : (
              <>
                {brands.length ? (
                  <View style={styles.group}>
                    <Text style={styles.kicker} accessibilityRole="header">
                      BRANDS
                    </Text>
                    {brands.map(([brand, count]) => (
                      <Pressable
                        key={brand}
                        onPress={() => setQuery(brand)}
                        accessibilityRole="button"
                        accessibilityLabel={`${brand}, ${count} ${count === 1 ? 'product' : 'products'}`}
                        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                      >
                        <View style={styles.brandMark}>
                          <Text style={styles.brandLetter}>{brand.charAt(0).toUpperCase()}</Text>
                        </View>
                        <View style={styles.flex}>
                          <Text style={styles.rowName}>{brand}</Text>
                          <Text style={styles.rowMeta}>{`${count} ${count === 1 ? 'product' : 'products'}`}</Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <View style={styles.group}>
                  <Text style={styles.kicker} accessibilityRole="header">
                    {settled ? `PRODUCTS · ${results.length}` : `${(category ? categoryLabel[category] : 'Products').toUpperCase()} · ${results.length}`}
                  </Text>
                  {quickAdd.isError ? <Notice>{toAppError(quickAdd.error).message}</Notice> : null}
                  {results.map((r) => (
                    <ResultRow
                      key={r.productId}
                      result={r}
                      existing={inLibrary.get(r.productId)}
                      onPress={() => open(r.productId)}
                      onAdd={() => add(r)}
                      adding={quickAdd.isPending && quickAdd.variables?.variantId === r.defaultVariantId}
                    />
                  ))}
                </View>
                <View style={styles.cantFind}>
                  <Text style={styles.kicker}>CAN’T FIND IT?</Text>
                  <AddElsewhere onLink={addFromLink} onManual={addManually} />
                </View>
              </>
            )}
          </>
        )}
      </Screen>

      <View pointerEvents="none" style={[styles.barBackdrop, { height: barBottom + BAR_HEIGHT + space.md }]} />
      <View style={[styles.barRow, { bottom: barBottom }]}>
        <View style={[styles.bar, focused && styles.barFocused]}>
          <Icon name="search" size={19} strokeWidth={1.9} />
          <TextInput
            ref={input}
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSubmitEditing={() => remember(query)}
            placeholder="Products, brands, shades"
            placeholderTextColor={colors.inkMuted}
            accessibilityLabel="Search products, brands and shades"
            autoFocus={modal}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            style={[styles.input, webNoOutline]}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={10}
              style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
            >
              <Icon name="close" size={12} color={colors.ground} strokeWidth={3} />
            </Pressable>
          ) : (
            <Pressable
              onPress={addManually}
              accessibilityRole="button"
              accessibilityLabel="Add a product yourself, with your own photo"
              hitSlop={8}
              style={({ pressed }) => [styles.camera, pressed && styles.pressed]}
            >
              <Icon name="camera" size={22} />
            </Pressable>
          )}
        </View>
        {showCancel ? (
          <Pressable onPress={cancel} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
            <Text style={styles.cancelLabel}>Cancel</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Thumb({ uri, category, name }: { uri: string | null; category: ProductCategory; name: string }) {
  return (
    <View style={styles.thumb} accessible={false} importantForAccessibility="no-hide-descendants">
      <Bottle uri={uri} category={category} name={name} scale={0.55} photoHeight={40} />
    </View>
  );
}

function ResultRow({
  result,
  existing,
  onPress,
  onAdd,
  adding,
}: {
  result: CatalogSearchResult;
  existing: LibraryEntry | undefined;
  onPress: () => void;
  onAdd: () => void;
  adding: boolean;
}) {
  const where = existing ? (existing.archivedAt ? 'Archived' : ownershipLabel[existing.ownershipStatus]) : null;
  // The + sits beside the row's button, not inside it: a button can't contain a button.
  return (
    <View style={styles.resultRow}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={[result.brand, result.name, where ? `in your library, ${where}` : null].filter(Boolean).join(', ')}
        accessibilityHint={existing ? 'Opens it in your library' : 'Opens the product'}
        style={({ pressed }) => [styles.row, styles.flex, pressed && styles.pressed]}
      >
        <Thumb uri={result.imageUrl} category={result.category} name={result.name} />
        <View style={styles.flex}>
          <Text style={styles.rowMeta} numberOfLines={1}>
            {result.brand}
          </Text>
          <Text style={styles.rowName} numberOfLines={2}>
            {result.name}
          </Text>
        </View>
      </Pressable>
      {where ? (
        <View style={styles.status}>
          <Text style={styles.statusLabel}>{where}</Text>
        </View>
      ) : (
        <Pressable
          onPress={onAdd}
          disabled={adding}
          accessibilityRole="button"
          accessibilityLabel={`Add ${result.name}`}
          accessibilityHint={result.defaultVariantId ? 'Adds it to Have' : 'Choose a shade or size first'}
          style={({ pressed }) => [styles.add, pressed && styles.pressed]}
        >
          {adding ? <ActivityIndicator color={colors.ink} /> : <Icon name="plus" size={18} strokeWidth={2.4} />}
        </Pressable>
      )}
    </View>
  );
}

function TopRatedRow({ product, existing, onPress }: { product: TopRated; existing: LibraryEntry | undefined; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${product.brand}, ${product.name}, rated ${product.average} by ${product.ratings} people${existing ? `, in your library, ${(existing.archivedAt ? 'Archived' : ownershipLabel[existing.ownershipStatus])}` : ''}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Thumb uri={product.imageUrl} category={product.category} name={product.name} />
      <View style={styles.flex}>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {product.brand}
        </Text>
        <Text style={styles.rowName} numberOfLines={1}>
          {product.name}
        </Text>
      </View>
      <View style={styles.score}>
        <Icon name="star" size={13} filled />
        <Text style={styles.scoreValue}>{product.average.toFixed(1)}</Text>
      </View>
    </Pressable>
  );
}

/** The two ways to add something the catalogue doesn't have: a shop link, or by hand. */
function AddElsewhere({ onLink, onManual }: { onLink: () => void; onManual: () => void }) {
  const rows = [
    { icon: 'link' as const, title: 'Paste a link', sub: 'From any shop or brand site. We fill in the details.', onPress: onLink },
    { icon: 'camera' as const, title: 'Add it yourself', sub: 'Take a photo and type the name.', onPress: onManual },
  ];
  return (
    <View style={styles.elsewhere}>
      {rows.map((r) => (
        <Pressable
          key={r.title}
          onPress={r.onPress}
          accessibilityRole="button"
          accessibilityLabel={`${r.title}. ${r.sub}`}
          style={({ pressed }) => [styles.elsewhereRow, pressed && styles.pressed]}
        >
          <View style={styles.elsewhereIcon}>
            <Icon name={r.icon} size={18} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.elsewhereTitle}>{r.title}</Text>
            <Text style={styles.elsewhereSub}>{r.sub}</Text>
          </View>
          <Icon name="chevronRight" size={16} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  noResults: { gap: 6, paddingTop: space.sm },
  noResultsTitle: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, color: colors.ink },
  noResultsBody: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: '#626262', marginBottom: space.md },
  cantFind: { gap: space.sm, marginTop: space.md },
  elsewhere: { borderTopWidth: 1, borderColor: '#EDEDEB' },
  elsewhereRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: space.md, borderBottomWidth: 1, borderColor: '#EDEDEB', paddingVertical: space.sm },
  elsewhereIcon: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  elsewhereTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  elsewhereSub: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: '#626262' },
  root: { flex: 1, backgroundColor: colors.ground },
  flex: { flex: 1 },
  pressed: { opacity: 0.55 },
  group: { gap: space.sm },
  kickerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1, color: colors.inkSoft },
  recentChips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  recentChip: {
    minHeight: 40,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.md,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.rule,
  },
  recentLabel: { fontFamily: fonts.regular, fontSize: 14, color: colors.ink, flexShrink: 1 },
  browseGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  browseTile: {
    width: '48.5%',
    minHeight: 64,
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: '#FAFAFA',
  },
  browseName: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
  browseHint: { fontFamily: fonts.regular, fontSize: 12, color: colors.inkSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.xs },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderBottomWidth: 1, borderColor: colors.rule },
  thumb: { width: 46, height: 46, borderRadius: 10, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  rowName: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink },
  rowMeta: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.inkSoft },
  brandMark: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.rule, alignItems: 'center', justifyContent: 'center' },
  brandLetter: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  status: { height: 30, paddingHorizontal: space.md, borderRadius: 15, backgroundColor: colors.ink, justifyContent: 'center' },
  statusLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.ground },
  add: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  score: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  scoreValue: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  barBackdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderTopWidth: 1,
    borderColor: colors.rule,
  },
  barRow: { position: 'absolute', left: space.xl, right: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bar: {
    flex: 1,
    height: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.lg,
    paddingRight: space.md,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.tile,
    boxShadow: '0 6px 18px rgba(0, 0, 0, 0.08)',
  },
  barFocused: { borderWidth: 1.5, borderColor: colors.ink },
  input: { flex: 1, height: BAR_HEIGHT, fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
  clear: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.inkMuted, alignItems: 'center', justifyContent: 'center' },
  camera: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  cancel: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.xs },
  cancelLabel: { fontFamily: fonts.medium, fontSize: 15, color: colors.ink },
});
