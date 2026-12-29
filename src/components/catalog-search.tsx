import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import Svg, { Path } from 'react-native-svg';
import { ActivityIndicator, FlatList, Keyboard, Pressable, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CatalogSearchResult } from '@/data/catalog';
import type { LibraryEntry } from '@/data/library';
import { useAddVariant } from '@/data/mutations';
import { useCatalogCount, useCatalogSearchPages, useCorrectedSearch, useLibrary, useRatingSummary, useRoutineIds, useTopRated } from '@/data/queries';
import type { TopRated } from '@/data/reviews';
import { CATEGORIES, categoryLabel, ownershipLabel, type OwnershipStatus, type ProductCategory } from '@/domain/library';
import { initialOf } from '@/domain/initial';
import { entryByProduct, normalize } from '@/domain/duplicates';
import { findYours, productLine, yourProducts, type YourProduct } from '@/domain/products';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { useRecentSearches } from '@/lib/recent-searches';
import { hideToast, useToast } from '@/lib/toast';
import { useToastPlace } from '@/lib/toast-place';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';
import { colors, fonts, radius, space, text } from '@/theme/tokens';
import { Icon } from './icons';
import { AddSheet, AddWays } from './add-sheet';
import { useBottles } from './bottle-actions';
import { ProductLine } from './product-line';
import { openItem } from './ProductRow';
import { WordFilter } from './word-filter';
import { Bottle } from './shelf';
import { ErrorState, LoadingState, Notice, PillAction, Screen, TextAction, TopBar, TopStrip } from './ui';
import { Text, TEXT_GROWS, TEXT_GROWS_LITTLE } from './text';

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
/** The fixed "can't find it?" place above the search bar (D92). */
const ADD_HEIGHT = 60;
/** The message with Undo and "It’s a spare", which stands in that place while it shows. */
const TOAST_ROOM = 124;
/** The floating tab bar: 48 pt buttons plus its padding (components/app-tabs.tsx). */
const TAB_BAR_HEIGHT = 60;

const webNoOutline = process.env.EXPO_OS === 'web' ? ({ outlineStyle: 'none' } as unknown as ViewStyle) : null;

/**
 * Search the catalogue and add what you find: the Search tab, and the Add product page.
 * The search bar sits at the bottom, in reach of your thumb, and rides up with the
 * keyboard. Idle, the page offers recent searches, categories to browse and the
 * best-rated products. Searching lists yours first, then brands and the catalogue (D127); + adds
 * one to your shelf, and anything you have already shows where it is instead.
 * Opened from the + in Want or Empties, `to` says so, and + adds it there (D129).
 */
export function CatalogSearch({ modal = false, to = 'owned' }: { modal?: boolean; to?: OwnershipStatus }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ProductCategory | null>(null);
  const [focused, setFocused] = useState(modal);
  const settled = useDebouncedValue(query.trim(), 250);
  const showResults = query.trim() !== '' || category !== null;
  const asTyped = useCatalogSearchPages(settled, category, showResults);
  const library = useLibrary();
  const topRated = useTopRated();
  const { recent, remember, clear } = useRecentSearches();
  const routine = useRoutineIds();
  const products = useMemo(() => yourProducts(library.data ?? [], routine), [library.data, routine]);

  // Nothing in the catalogue or among yours: search again with the misspelled words put right (D129).
  const missed = showResults && settled !== '' && !asTyped.isPlaceholderData && asTyped.data?.pages[0]?.length === 0 && !findYours(products, settled, category).length;
  const fix = useCorrectedSearch(settled, missed);
  const corrected = missed ? (fix.data ?? null) : null;
  /** What's really being looked for. */
  const wanted = corrected ?? settled;
  const search = useCatalogSearchPages(wanted, category, showResults);
  const count = useCatalogCount(wanted, category, showResults);
  const total = count.data ?? null;
  const found = useMemo(() => (showResults ? (search.data?.pages.flat() ?? []) : []), [search.data, showResults]);
  const typing = query.trim() !== settled;

  // Which catalogue products are already in the library, and how.
  const inLibrary = useMemo(() => entryByProduct(library.data ?? []), [library.data]);

  // Brands whose name matches what you typed, with how many of their products came up.
  const brands = useMemo(() => {
    // "loreal" finds L'Oréal: no accents, no punctuation.
    const plain = (t: string) => normalize(t).replace(/ /g, '');
    const q = plain(wanted);
    if (!q) return [];
    const counts = new Map<string, number>();
    for (const r of found) if (plain(r.brand).includes(q)) counts.set(r.brand, (counts.get(r.brand) ?? 0) + 1);
    return [...counts].filter(([b]) => plain(b) !== q).slice(0, 3);
  }, [found, wanted]);

  // Yours first (D127), one row each however many you have. What you add from this list stays where
  // you tapped it, instead of jumping up to Yours.
  const [justAdded, setJustAdded] = useState<ReadonlySet<string>>(new Set());
  const mine = useMemo(
    () => (showResults ? findYours(products, wanted, category).filter((p) => !justAdded.has(p.entry.productId ?? '')) : []),
    [products, wanted, category, showResults, justAdded],
  );
  const results = useMemo(() => {
    const above = new Set(mine.map((p) => p.entry.productId));
    return found.filter((r) => !above.has(r.productId));
  }, [found, mine]);
  const others = total === null ? null : Math.max(results.length, total - new Set(mine.flatMap((p) => (p.entry.productId && p.entry.productIsPublic !== false ? [p.entry.productId] : []))).size);
  /** The same product may be here in two shades. */
  const rowsOf = (productId: string) => products.filter((p) => p.entry.productId === productId);

  /** Carried to the next page: it adds there too. */
  const where = to === 'owned' ? {} : { to };
  const bottles = useBottles();
  const quickAdd = useAddVariant();
  // Several can be on their way at once: each shows its own progress, and one that fails is named.
  const [adding, setAdding] = useState<ReadonlySet<string>>(new Set());
  const [notAdded, setNotAdded] = useState<string | null>(null);
  // "It's a spare" is about what you just added here: on another product's page it would read as that one.
  const added = useRef<number | null>(null);
  useFocusEffect(
    useCallback(
      () => () => {
        if (added.current !== null) hideToast(added.current);
      },
      [],
    ),
  );
  // + adds a single-shade product straight away, as open; with shades or sizes, pick one first.
  const add = (r: CatalogSearchResult) => {
    if (wanted) remember(wanted);
    const variantId = r.defaultVariantId;
    if (!variantId) return router.push({ pathname: '/add/[productId]', params: { productId: r.productId, ...where } });
    // Room to see the rest of the list above the message.
    Keyboard.dismiss();
    setNotAdded(null);
    setAdding((now) => new Set(now).add(variantId));
    setJustAdded((now) => new Set(now).add(r.productId));
    quickAdd
      .mutateAsync({ variantId, status: to, notes: null })
      .then(({ libraryItemId }) => {
        added.current = bottles.sayAdded(libraryItemId, r.name, to);
      })
      .catch((e: unknown) => setNotAdded(`${r.name}: ${toAppError(e).message}`))
      .finally(() => setAdding((now) => new Set([...now].filter((id) => id !== variantId))));
  };
  // The black label: with only one of it, it moves right here; with more to it, its page has the rest.
  const change = (productId: string) => {
    const rows = rowsOf(productId);
    const p = rows[0];
    const existing = inLibrary.get(productId);
    if (p && rows.length === 1 && !p.empties && p.open.length + p.spares.length + Number(p.entry.ownershipStatus === 'wishlist') === 1) return bottles.askWhere(p.entry);
    if (existing) openItem(existing.id);
  };
  const open = (productId: string) => {
    if (wanted) remember(wanted);
    const existing = inLibrary.get(productId);
    if (existing) router.push({ pathname: '/item/[id]', params: { id: existing.id } });
    else router.push({ pathname: '/add/[productId]', params: { productId, ...where } });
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
  // "can't find it? add it here" (D92): its own fixed place above the search bar while there are
  // results to look through. The list scrolls only above it, so nothing ever goes under it.
  const [addOpen, setAddOpen] = useState(false);
  // With nothing found, the ways to add it are on the page itself.
  const checking = search.isPending || typing || (missed && fix.isLoading);
  const nothing = showResults && !checking && !search.isError && !results.length && !mine.length;
  const showAdd = showResults && !nothing;
  const addBottom = barBottom + BAR_HEIGHT + space.sm;
  // A message stands above the bar, in place of "can't find it?", and the list ends above it: on the
  // bar its Undo was where Cancel is, and over the list it would be on the next product's +.
  useToastPlace('bottom', addBottom);
  const telling = useToast() !== null;

  return (
    <View style={styles.root}>
      {/* No title on screen: the bar says what the page is. VoiceOver still hears a "Search" heading. */}
      {modal ? null : (
        <Text accessibilityRole="header" style={styles.hiddenHeading}>
          Search
        </Text>
      )}
      {!showResults ? (
        <Screen
          bottomInset={modal}
          // The search bar rides above the keyboard on its own, so the page doesn't need to scroll for it.
          revealFields={false}
          contentStyle={[{ paddingBottom: barBottom + BAR_HEIGHT + space.xxl }, modal ? null : { paddingTop: insets.top + space.xxl }]}
        >
          {modal ? <TopBar onBack={() => goBack()} icon="close" backLabel="Close" title={to === 'owned' ? 'Add product' : `Add to ${ownershipLabel[to]}`} /> : null}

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
                      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.recentLabel} numberOfLines={1}>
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
        </Screen>
      ) : (
        // Results load 20 at a time and only the rows on screen are drawn (D74), so a big catalogue stays quick.
        <FlatList
          style={[styles.root, showAdd && { marginBottom: addBottom + (telling ? TOAST_ROOM : ADD_HEIGHT) }]}
          data={results}
          keyExtractor={(r) => r.productId}
          renderItem={({ item: r }) => (
            <ResultRow
              result={r}
              where={whereIs(rowsOf(r.productId), inLibrary.get(r.productId))}
              onPress={() => open(r.productId)}
              onAdd={() => add(r)}
              onChange={() => change(r.productId)}
              adding={r.defaultVariantId !== null && adding.has(r.defaultVariantId)}
              to={to}
            />
          )}
          onEndReached={() => {
            if (search.hasNextPage && !search.isFetchingNextPage) void search.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.list, { paddingTop: modal ? insets.top + space.xl : insets.top + space.xxl, paddingBottom: showAdd ? space.xl : barBottom + BAR_HEIGHT + space.xxl }]}
          ListHeaderComponent={
            <View style={styles.listHead}>
              {modal ? <TopBar onBack={() => goBack()} icon="close" backLabel="Close" title={to === 'owned' ? 'Add product' : `Add to ${ownershipLabel[to]}`} /> : null}
              <WordFilter
                label="Category"
                options={[{ value: 'all' as const, label: 'All' }, ...CATEGORIES.map((c) => ({ value: c, label: categoryLabel[c] }))]}
                value={category ?? 'all'}
                onChange={(c) => setCategory(c === 'all' ? null : c)}
              />
              {corrected && !checking && (results.length || mine.length) ? (
                <View accessibilityLiveRegion="polite">
                  <Text style={styles.noResultsTitle}>{`Results for “${corrected}”`}</Text>
                  <Text style={styles.rowMeta}>{`Nothing matches “${settled}”`}</Text>
                </View>
              ) : null}
              {mine.length ? (
                <View>
                  <Text style={styles.kicker} accessibilityRole="header">
                    YOURS
                  </Text>
                  {mine.map((p) => (
                    <ProductLine
                      key={p.key}
                      product={p.entry}
                      sub={productLine(p, true)}
                      onPress={() => {
                        remember(wanted);
                        openItem(p.entry.id);
                      }}
                      right={
                        <AddRound
                          label={p.open.length || p.spares.length || p.empties ? `Got another ${p.entry.name}` : `Got ${p.entry.name}`}
                          onPress={() => (p.open.length || p.spares.length || p.empties ? bottles.gotAnother(p.entry) : bottles.gotIt(p.entry))}
                          busy={bottles.busy}
                        />
                      }
                    />
                  ))}
                </View>
              ) : null}
              {brands.length ? (
                <View style={styles.group}>
                  <Text style={styles.kicker} accessibilityRole="header">
                    BRANDS
                  </Text>
                  {brands.map(([brand, n]) => (
                    <Pressable
                      key={brand}
                      onPress={() => setQuery(brand)}
                      accessibilityRole="button"
                      accessibilityLabel={`${brand}, ${n} ${n === 1 ? 'product' : 'products'}`}
                      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                    >
                      <View style={styles.brandMark}>
                        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.brandLetter}>{initialOf(brand)}</Text>
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.rowName}>{brand}</Text>
                        <Text style={styles.rowMeta}>{`${n} ${n === 1 ? 'product' : 'products'}`}</Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {results.length ? (
                <Text style={styles.kicker} accessibilityRole="header">
                  {`${settled ? 'IN THE CATALOGUE' : (category ? categoryLabel[category] : 'Products').toUpperCase()}${others !== null ? ` · ${others}` : ''}`}
                </Text>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            checking ? (
              <LoadingState label="Searching the catalogue" />
            ) : search.isLoadingError ? (
              <ErrorState message={toAppError(search.error).message} onRetry={() => search.refetch()} />
            ) : mine.length ? undefined : (
              <View style={styles.noResults}>
                <Text style={styles.noResultsTitle} accessibilityRole="header">
                  {settled ? `No results for “${settled}”${category ? ` in ${categoryLabel[category]}` : ''}` : `Nothing in ${category ? categoryLabel[category] : 'the catalogue'} yet`}
                </Text>
                <Text style={styles.noResultsBody}>
                  {settled && category ? 'It may be in another category. Or add it yourself: it’s in your products right away.' : 'Add it yourself. It’s in your products right away.'}
                </Text>
                {settled && category ? (
                  <View style={styles.everywhere}>
                    <PillAction label="Search all categories" onPress={() => setCategory(null)} />
                  </View>
                ) : null}
                <AddWays name={settled} category={category} to={to} />
              </View>
            )
          }
          ListFooterComponent={
            results.length ? (
              search.isFetchingNextPage ? (
                <View style={styles.more} accessibilityLiveRegion="polite">
                  <ActivityIndicator color={colors.ink} />
                  <Text style={styles.rowMeta}>Loading more…</Text>
                </View>
              ) : search.isFetchNextPageError ? (
                <View style={styles.more} accessibilityLiveRegion="polite">
                  <Text style={styles.rowMeta}>The rest didn’t load.</Text>
                  <PillAction label="Try again" onPress={() => void search.fetchNextPage()} />
                </View>
              ) : undefined
            ) : undefined
          }
        />
      )}
      {showResults ? <TopStrip /> : null}
      {bottles.sheet}

      {/* By the search bar, in sight however far down the list the + was. */}
      {showAdd && notAdded && !telling ? (
        <View style={[styles.addError, { bottom: addBottom + ADD_HEIGHT }]}>
          <Notice>{notAdded}</Notice>
        </View>
      ) : null}
      {/* Before the strip, so it doesn't cut the + button's shadow. */}
      <View pointerEvents="none" style={[styles.barBackdrop, showAdd && styles.barBackdropPlain, { height: barBottom + BAR_HEIGHT + space.md }]} />
      {showAdd && !telling ? (
        <View style={[styles.addStrip, { bottom: addBottom }]}>
          <View style={styles.addNote} accessible={false} importantForAccessibility="no-hide-descendants">
            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.addHand}>can’t find it?</Text>
            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.addHand, styles.addHandSecond]}>add it here</Text>
          </View>
          <Svg width={52} height={34} viewBox="0 0 52 34" fill="none" accessible={false}>
            <Path d="M3 26 C 16 34, 32 30, 46 16" stroke={colors.inkHand} strokeWidth={2} strokeLinecap="round" />
            <Path d="M37 14 L 47 15 L 45 25" stroke={colors.inkHand} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setAddOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={settled ? `Can’t find it? Add “${settled}”` : 'Can’t find it? Add a product'}
            style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
          >
            <Icon name="plus" size={22} strokeWidth={2.4} color={colors.ground} />
          </Pressable>
        </View>
      ) : null}
      <AddSheet visible={addOpen} onClose={() => setAddOpen(false)} name={settled} category={category} to={to} />
      <View style={[styles.barRow, showCancel && styles.barRowCancel, { bottom: barBottom }]}>
        <View style={[styles.bar, focused && styles.barFocused]}>
          <Icon name="search" size={19} strokeWidth={1.9} />
          <TextInput
            selectionColor={colors.ink}
            maxFontSizeMultiplier={TEXT_GROWS}
            ref={input}
            value={query}
            onChangeText={(t) => {
              setQuery(t);
              setNotAdded(null);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSubmitEditing={() => remember(query)}
            placeholder={category ? `Search ${categoryLabel[category].toLowerCase()}` : 'Products and brands'}
            placeholderTextColor={colors.inkMuted}
            accessibilityLabel="Search products and brands"
            autoFocus={modal}
            autoCorrect={false}
            spellCheck={false}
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
              onPress={() => router.push({ pathname: '/add/photo', params: where })}
              accessibilityRole="button"
              accessibilityLabel="Add with a photo"
              hitSlop={8}
              style={({ pressed }) => [styles.camera, pressed && styles.pressed]}
            >
              <Icon name="camera" size={22} />
            </Pressable>
          )}
        </View>
        {showCancel ? (
          <Pressable onPress={cancel} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.cancelLabel}>Cancel</Text>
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

/** For VoiceOver: "already in Have", "already archived". */
const alreadyIn = (where: string) => (where === 'Archived' ? 'already archived' : `already in ${where}`);

/** The black label on something you have already: where it is now. */
function whereIs(rows: readonly YourProduct<LibraryEntry>[], existing: LibraryEntry | undefined): string | null {
  if (!existing) return null;
  if (rows.some((p) => p.open.length)) return 'On shelf';
  if (rows.some((p) => p.spares.length)) return 'Spare';
  if (rows.some((p) => p.wanted)) return ownershipLabel.wishlist;
  if (rows.length) return ownershipLabel.finished;
  return 'Archived';
}

function AddRound({ label, hint, onPress, busy }: { label: string; hint?: string; onPress: () => void; busy: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ busy }}
      style={({ pressed }) => [styles.add, pressed && styles.pressed]}
    >
      {busy ? <ActivityIndicator color={colors.ink} /> : <Icon name="plus" size={18} strokeWidth={2.4} />}
    </Pressable>
  );
}

function ResultRow({
  result,
  where,
  onPress,
  onAdd,
  onChange,
  adding,
  to,
}: {
  result: CatalogSearchResult;
  /** "On shelf", when you have it. */
  where: string | null;
  onPress: () => void;
  onAdd: () => void;
  /** The label was tapped: put it somewhere else. */
  onChange: () => void;
  adding: boolean;
  to: OwnershipStatus;
}) {
  const { data: rated } = useRatingSummary(result.productId);
  const average = rated?.ratings ? rated.average : null;
  return (
    <ProductLine
      product={result}
      lines={2}
      onPress={onPress}
      hint={[categoryLabel[result.category], average ? `rated ${average} by ${rated!.ratings}` : null, where ? `you have it: ${where}` : null].filter(Boolean).join(', ')}
      sub={
        <View style={styles.rated}>
          <Text style={styles.rowMeta}>{`${categoryLabel[result.category]} · `}</Text>
          {average ? (
            <>
              <Icon name="star" size={12} filled />
              <Text style={styles.ratedValue}>{average.toFixed(1)}</Text>
              <Text style={styles.rowMeta}>{`(${rated!.ratings})`}</Text>
            </>
          ) : (
            // Nothing until it's known: "No ratings yet" shouldn't blink on every row.
            <Text style={styles.rowMeta}>{rated ? 'No ratings yet' : ''}</Text>
          )}
        </View>
      }
      right={
        where ? (
          <Pressable
            onPress={onChange}
            accessibilityRole="button"
            accessibilityLabel={`${where}. Change where ${result.name} is`}
            hitSlop={8}
            style={({ pressed }) => [styles.status, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.statusLabel}>
              {where}
            </Text>
          </Pressable>
        ) : (
          <AddRound label={`Add ${result.name}`} hint={result.defaultVariantId ? to === 'owned' ? 'Adds it to your shelf' : `Adds it to ${ownershipLabel[to]}` : 'Choose a shade or size first'} onPress={onAdd} busy={adding} />
        )
      }
    />
  );
}

function TopRatedRow({ product, existing, onPress }: { product: TopRated; existing: LibraryEntry | undefined; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${product.brand}, ${product.name}, rated ${product.average} by ${product.ratings} ${product.ratings === 1 ? 'person' : 'people'}${existing ? `, ${alreadyIn(existing.archivedAt ? 'Archived' : ownershipLabel[existing.ownershipStatus])}` : ''}`}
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
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.scoreValue}>{product.average.toFixed(1)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  noResults: { gap: 6, paddingTop: space.sm },
  noResultsTitle: { ...text.subheading, color: colors.ink },
  everywhere: { alignSelf: 'flex-start' },
  noResultsBody: { ...text.body, color: colors.inkSoft, marginBottom: space.md },
  addStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ADD_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: space.xs,
    paddingHorizontal: space.xl,
    backgroundColor: colors.ground,
  },
  addError: { position: 'absolute', left: 0, right: 0, paddingHorizontal: space.xl, paddingVertical: space.sm, backgroundColor: colors.ground },
  addNote: { alignItems: 'flex-start', transform: [{ rotate: '-2deg' }] },
  // Caveat draws past its measured width: without the padding the last letter is cut off.
  addHand: { paddingRight: 8, fontFamily: fonts.hand, fontSize: 22, lineHeight: 22, color: colors.inkHand },
  addHandSecond: { marginLeft: space.lg },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.18)',
  },
  list: { paddingHorizontal: space.xl },
  hiddenHeading: { position: 'absolute', top: 0, left: 0, width: 1, height: 1, overflow: 'hidden', color: 'transparent' },
  listHead: { gap: space.xl, marginBottom: space.sm },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 56 },
  root: { flex: 1, backgroundColor: colors.ground },
  flex: { flex: 1 },
  pressed: { opacity: 0.55 },
  group: { gap: space.sm },
  kickerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { ...text.kicker, color: colors.inkSoft },
  recentChips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  recentChip: {
    minHeight: 44,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.md,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.rule,
  },
  recentLabel: { ...text.bodySm, color: colors.ink, flexShrink: 1 },
  browseGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  browseTile: {
    // Two a row, filling it to the page's edge.
    width: '47%',
    flexGrow: 1,
    minHeight: 64,
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: space.lg,
    // Room above and below when the phone's text is large.
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.rule,
    backgroundColor: colors.wash,
  },
  browseName: { ...text.label, color: colors.ink },
  browseHint: { ...text.small, color: colors.inkSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingVertical: space.xs },
  rated: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  ratedValue: { ...text.smallStrong, color: colors.ink },
  thumb: { width: 46, height: 46, borderRadius: 10, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  rowName: { ...text.label, color: colors.ink },
  rowMeta: { ...text.small, color: colors.inkSoft },
  brandMark: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.rule, alignItems: 'center', justifyContent: 'center' },
  brandLetter: { ...text.strongSm, color: colors.ink },
  status: { height: 30, paddingHorizontal: space.md, borderRadius: 15, backgroundColor: colors.ink, justifyContent: 'center' },
  statusLabel: { ...text.smallStrong, color: colors.ground },
  add: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  score: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  scoreValue: { ...text.strongSm, color: colors.ink },
  barBackdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderTopWidth: 1,
    borderColor: colors.rule,
  },
  // Under the "can't find it?" strip (D92) the backdrop draws no line: the strip and bar read as one.
  barBackdropPlain: { borderTopWidth: 0 },
  barRow: { position: 'absolute', left: space.xl, right: space.xl, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // Cancel has its own space around it.
  barRowCancel: { right: space.xl - space.xs },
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
  cancelLabel: { ...text.label, color: colors.ink },
});
