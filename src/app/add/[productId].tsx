import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CreditBadge } from '@/components/photo-credit';
import { FromEveryone, RatingLine } from '@/components/reviews';
import { Bottle } from '@/components/shelf';
import { ProductPhoto } from '@/components/product-photo';
import { ReportRow, ReportSheet } from '@/components/report-problem';
import { Sheet } from '@/components/sheet';
import { ShopStack } from '@/components/where-to-buy';
import { AppText, Button, IconButton, LoadingState, Notice, Screen, Section, TextAction, TopBar } from '@/components/ui';
import { Text } from '@/components/text';
import type { CatalogVariant } from '@/data/catalog';
import { useAddVariant } from '@/data/mutations';
import { keys, useCatalogProduct, useLibrary } from '@/data/queries';
import { categoryLabel, ownershipLabel, variantKind, type OwnershipStatus } from '@/domain/library';
import { toAppError } from '@/lib/errors';
import { anotherOne } from '@/lib/another-one';
import { goBack } from '@/lib/navigation';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { colors, fonts, space, text } from '@/theme/tokens';

const variantName = (v: CatalogVariant) => v.label ?? v.shadeName ?? v.sizeLabel ?? 'Standard';

const ADD_LABEL: Record<OwnershipStatus, string> = { owned: 'I have it', wishlist: 'I want it', finished: 'I used it up' };
/** The black button, the one beside it and the small one, by where you came from. */
const WAYS: Record<OwnershipStatus, [OwnershipStatus, OwnershipStatus, OwnershipStatus]> = {
  owned: ['owned', 'wishlist', 'finished'],
  wishlist: ['wishlist', 'owned', 'finished'],
  finished: ['finished', 'owned', 'wishlist'],
};

/** The photo at the top, below the status bar. */
const PHOTO_HEIGHT = 270;
/** The bar with Back, below the status bar. */
const HEADER = 52;

/**
 * A catalogue product you don't have yet (D79; canvas "Adding a product you don't have", D2): the
 * same photo, shops and title as your own products' page, but no Yours | Reviews tabs, since
 * nothing is yours yet. Pick a shade or size, read the reviews, then I have it · I want it at the
 * bottom; Empties is the small "Used it up already?". Come from the + in Want or Empties (`to`,
 * D129) and that one is the black button. Adding opens the product's own page.
 */
export default function AddProductScreen() {
  // `variantId`: the shade or size already known, from a link's barcode.
  // `another`: they have it and want another one, so one with nothing to choose goes straight to the form.
  const { productId, variantId, another, to } = useLocalSearchParams<{ productId: string; variantId?: string; another?: string; to?: string }>();
  const [main, second, small] = WAYS[to === 'wishlist' || to === 'finished' ? to : 'owned'];
  const product = useCatalogProduct(productId);
  const library = useLibrary();
  const add = useAddVariant();
  const insets = useSafeAreaInsets();
  // The photo runs up behind the clock; once it has scrolled away the page color goes there.
  const [pastPhoto, setPastPhoto] = useState(false);
  // A new key closes the shops again.
  const [shopsKey, setShopsKey] = useState(0);
  const foldShops = () => setShopsKey((k) => k + 1);

  const variants = useMemo(() => product.data?.variants ?? [], [product.data]);
  const single = variants.length === 1;
  const [picked, setPicked] = useState<string | null>(variantId ?? null);
  const variant = single ? variants[0] : variants.find((v) => v.id === picked);
  const [needsChoice, setNeedsChoice] = useState(false);
  const [adding, setAdding] = useState<OwnershipStatus | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reporting, setReporting] = useState(false);

  // Which of this product's shades/sizes are already in your products, and where.
  const owned = useMemo(() => {
    const byVariant = new Map<string, { id: string; where: string }>();
    for (const e of library.data ?? []) if (e.variantId) byVariant.set(e.variantId, { id: e.id, where: e.archivedAt ? 'Archived' : ownershipLabel[e.ownershipStatus] });
    return byVariant;
  }, [library.data]);
  const existing = variant ? owned.get(variant.id) : undefined;

  const openItem = (id: string, flag: 'added' | 'existing') => router.replace({ pathname: '/item/[id]', params: { id, [flag]: '1' } });

  const addTo = (status: OwnershipStatus) => {
    if (!variant) return setNeedsChoice(true);
    setAdding(status);
    add.mutate(
      { variantId: variant.id, status, notes: null },
      // The product's own page takes over: the sticker is on, the Yours tab is there (with Undo).
      { onSuccess: (r) => openItem(r.libraryItemId, r.created ? 'added' : 'existing'), onSettled: () => setAdding(null) },
    );
  };

  useLeaveEmptyPage({
    reads: [product],
    found: Boolean(product.data),
    gone: 'This product isn’t in the catalogue any more.',
    what: 'This product',
    again: { pathname: '/add/[productId]', params: { productId, ...(variantId ? { variantId } : {}), ...(another ? { another } : {}), ...(to ? { to } : {}) } },
    // The search results, Top rated and your products it may have been opened from.
    refresh: [['catalog', 'search'], keys.topRated, keys.library],
  });

  if (!product.data) {
    return (
      <Screen bottomInset>
        <TopBar onBack={() => goBack('/search')} />
        <LoadingState label="Loading product" closes />
      </Screen>
    );
  }

  const p = product.data;
  const kind = variantKind(variants);
  const known = { brand: p.brand, name: p.name, category: p.category };
  if (another && single) return <Redirect href={anotherOne(known)} />;
  const shown = variant ?? variants[0];
  const photo = shown?.imageUrl ?? p.imageUrl;
  const barHeight = 52 + space.md * 2 + insets.bottom + (existing ? 32 : 0);

  return (
    <View style={styles.root}>
      {/* Stays put while the page scrolls, like on your own product's page. First here, so a screen reader starts with Back. */}
      <View style={[styles.header, { height: insets.top + HEADER }, pastPhoto && styles.headerSolid]} pointerEvents="box-none">
        <IconButton icon="back" tone="white" size={44} iconSize={20} onPress={() => goBack('/search')} accessibilityLabel="Back" />
        {/* Only holds Report a problem, so not while only you see it: an admin looks at it anyway before it's published (D88). */}
        {p.isPublic ? <IconButton icon="more" tone="white" size={44} iconSize={20} onPress={() => setMenuOpen(true)} accessibilityLabel="More" /> : null}
      </View>
      <Screen
        bottomInset
        // The bar above does this here.
        topStrip={false}
        onScroll={(e) => setPastPhoto(e.nativeEvent.contentOffset.y > PHOTO_HEIGHT - HEADER)}
        onScrollBeginDrag={foldShops}
        contentStyle={[styles.content, { paddingTop: 0, paddingBottom: barHeight + space.xl + insets.bottom }]}
      >
        {/* A tap on the photo that nothing on it takes folds the shops back. */}
        <View style={[styles.hero, { height: insets.top + PHOTO_HEIGHT }]} onStartShouldSetResponder={() => true} onResponderRelease={foldShops}>
          <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.heroArt, { top: insets.top + 44 }]}>
            {photo ? (
              <ProductPhoto uri={photo} style={StyleSheet.absoluteFill} fallback={<Bottle uri={null} category={p.category} name={p.name} scale={2} />} />
            ) : (
              <Bottle uri={null} category={p.category} name={p.name} sub={variant && !single ? variantName(variant) : null} scale={2} />
            )}
          </View>
          <CreditBadge credit={shown?.imageUrl ? null : (p.imageCredit ?? null)} sourceUrl={p.sourceUrl} />
          <ShopStack key={shopsKey} productId={p.id} productName={p.name} top={insets.top + 60} />
        </View>

        <View style={styles.titleBlock}>
          {p.brand ? <Text style={styles.brand}>{p.brand}</Text> : null}
          <Text style={styles.name} accessibilityRole="header">
            {p.name}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.meta}>{categoryLabel[p.category]}</Text>
            <RatingLine productId={p.id} separator />
          </View>
        </View>

      {!single ? (
        <Section label={kind} right={`${variants.length} ${kind === 'Shade' ? 'shades' : 'sizes'}`}>
          <View accessibilityRole="radiogroup" accessibilityLabel={kind}>
            {variants.map((v) => {
              const selected = v.id === picked;
              const have = owned.get(v.id);
              return (
                <Pressable
                  key={v.id}
                  onPress={() => {
                    setPicked(v.id);
                    setNeedsChoice(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={[variantName(v), have ? `Already in ${have.where}` : null]
                    .filter(Boolean)
                    .join(', ')}
                  style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
                >
                  <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
                  <AppText variant="label" style={styles.flex} numberOfLines={2}>
                    {variantName(v)}
                  </AppText>
                  {have ? (
                    <AppText variant="small" numberOfLines={1}>
                      {have.where}
                    </AppText>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          <TextAction label="Mine isn’t listed" onPress={() => router.push(anotherOne({ ...known, ask: kind === 'Shade' ? 'shade' : 'size' }))} />
        </Section>
      ) : null}

        {/* Deciding whether you want it: what other people think. */}
        <FromEveryone productId={p.id} productName={p.name} />

        {existing ? null : (
          <View style={styles.center}>
            <TextAction label={small === 'finished' ? 'Used it up already?' : ADD_LABEL[small]} onPress={() => addTo(small)} disabled={add.isPending} />
          </View>
        )}
      </Screen>

      <View style={[styles.bar, { paddingBottom: insets.bottom + space.md }]}>
        {/* By the buttons just tapped: the list may be scrolled out of sight. */}
        {needsChoice ? <Notice>{`Choose a ${kind.toLowerCase()} first.`}</Notice> : null}
        {add.isError ? <Notice>{toAppError(add.error).message}</Notice> : null}
        {/* One you have, or a shade you have, chosen from the list: the same two places offer what's left to do. */}
        {existing ? (
          <Text style={styles.already} accessibilityLiveRegion="polite">
            {`${variant && !single ? `${variantName(variant)} is` : 'It’s'} already ${existing.where === 'Archived' ? 'archived' : `in ${existing.where}`}.`}
          </Text>
        ) : null}
        <View style={styles.barButtons}>
          <View style={styles.flex}>
            {existing ? (
              <Button label="Open it" onPress={() => openItem(existing.id, 'existing')} />
            ) : (
              <Button label={ADD_LABEL[main]} onPress={() => addTo(main)} loading={adding === main} disabled={add.isPending} />
            )}
          </View>
          <View style={styles.flex}>
            {existing ? (
              <Button
                label="Add another"
                variant="secondary"
                onPress={() => router.push(anotherOne({ ...known, variant: variant && !single ? variantName(variant) : null }))}
              />
            ) : (
              <Button label={ADD_LABEL[second]} variant="secondary" onPress={() => addTo(second)} loading={adding === second} disabled={add.isPending} />
            )}
          </View>
        </View>
      </View>

      {p.isPublic ? (
        <>
          <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)}>
            {(close) => <ReportRow onPress={() => close(() => setReporting(true))} last />}
          </Sheet>
          <ReportSheet visible={reporting} onClose={() => setReporting(false)} productId={p.id} productName={p.name} />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ground },
  flex: { flex: 1 },
  content: { gap: space.xl },
  center: { alignItems: 'center' },
  choice: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderBottomWidth: 1,
    borderColor: colors.rule,
  },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.fieldBorder, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.ink, borderWidth: 2 },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink },
  // As on your own products' page (item/[id]): edge to edge, warm grey, round white back button.
  hero: { marginHorizontal: -space.xl, backgroundColor: colors.wash, overflow: 'hidden' },
  heroArt: { position: 'absolute', left: 48, right: 48, bottom: 20, alignItems: 'center', justifyContent: 'center' },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    paddingHorizontal: 12,
    paddingBottom: 4,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  headerSolid: { backgroundColor: colors.ground, borderBottomWidth: 1, borderColor: colors.rule },
  titleBlock: { gap: 2, marginTop: -space.xs },
  brand: { ...text.bodySm, color: colors.inkSoft },
  name: { fontFamily: fonts.semibold, fontSize: 28, lineHeight: 33, letterSpacing: -0.6, color: colors.ink },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 2 },
  meta: { ...text.bodySm, color: colors.inkSoft },
  // I have it · I want it, kept on screen while you read the reviews.
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    backgroundColor: colors.ground,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.rule,
  },
  already: { ...text.bodySm, color: colors.ink, textAlign: 'center' },
  barButtons: { flexDirection: 'row', gap: space.md },
  pressed: { opacity: 0.5 },
});
