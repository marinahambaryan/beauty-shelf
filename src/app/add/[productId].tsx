import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CreditBadge } from '@/components/photo-credit';
import { FromEveryone, RatingLine } from '@/components/reviews';
import { Bottle } from '@/components/shelf';
import { ShopStack } from '@/components/where-to-buy';
import { AppText, Button, EmptyState, ErrorState, IconButton, LoadingState, Notice, Screen, Section, TextAction, TopBar } from '@/components/ui';
import type { CatalogVariant } from '@/data/catalog';
import { useAddVariant } from '@/data/mutations';
import { useCatalogProduct, useLibrary } from '@/data/queries';
import { categoryLabel, ownershipLabel, variantKind, type OwnershipStatus } from '@/domain/library';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { colors, fonts, space, text } from '@/theme/tokens';

const variantName = (v: CatalogVariant) => v.label ?? v.shadeName ?? v.sizeLabel ?? 'Standard';

/**
 * A catalogue product you don't have yet (D79; canvas "Adding a product you don't have", D2): the
 * same photo, shops and title as your own products' page, but no Yours | Reviews tabs, since
 * nothing is yours yet. Pick a shade or size, read the reviews, then I have it · I want it at the
 * bottom; Empties is the small "Used it up already?". Adding opens the product's own page.
 */
export default function AddProductScreen() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const product = useCatalogProduct(productId);
  const library = useLibrary();
  const add = useAddVariant();
  const insets = useSafeAreaInsets();

  const variants = useMemo(() => product.data?.variants ?? [], [product.data]);
  const single = variants.length === 1;
  const [picked, setPicked] = useState<string | null>(null);
  const variant = single ? variants[0] : variants.find((v) => v.id === picked);
  const [needsChoice, setNeedsChoice] = useState(false);
  const [adding, setAdding] = useState<OwnershipStatus | null>(null);

  // Which of this product's shades/sizes are already in your products, and where.
  const owned = useMemo(() => {
    const byVariant = new Map<string, { id: string; status: OwnershipStatus }>();
    for (const e of library.data ?? []) if (e.variantId) byVariant.set(e.variantId, { id: e.id, status: e.ownershipStatus });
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

  if (product.isPending) {
    return (
      <Screen bottomInset>
        <TopBar onBack={() => goBack('/search')} />
        <LoadingState label="Loading product" />
      </Screen>
    );
  }
  if (product.isError || !product.data) {
    return (
      <Screen bottomInset>
        <TopBar onBack={() => goBack('/search')} />
        {product.isError ? (
          <ErrorState message={toAppError(product.error).message} onRetry={() => product.refetch()} />
        ) : (
          <EmptyState title="This product isn’t in the catalogue" body="It may have been removed. Search again, or type it in." />
        )}
      </Screen>
    );
  }

  const p = product.data;
  const kind = variantKind(variants);
  const shown = variant ?? variants[0];
  const photo = shown?.imageUrl ?? p.imageUrl;
  const barHeight = 52 + space.md * 2 + insets.bottom;

  return (
    <View style={styles.root}>
      <Screen bottomInset contentStyle={[styles.content, { paddingTop: 0, paddingBottom: (existing ? space.xxxl : barHeight + space.xl) + insets.bottom }]}>
        <View style={[styles.hero, { height: insets.top + 270 }]}>
          <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.heroArt, { top: insets.top + 44 }]}>
            {photo ? (
              <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
            ) : (
              <Bottle uri={null} category={p.category} name={p.name} sub={shown && !single ? variantName(shown) : null} scale={2} />
            )}
          </View>
          <View style={[styles.heroButton, { top: insets.top + 4, left: 12 }]}>
            <IconButton icon="back" tone="white" size={44} iconSize={20} onPress={() => goBack('/search')} accessibilityLabel="Back" />
          </View>
          <CreditBadge credit={shown?.imageUrl ? null : (p.imageCredit ?? null)} sourceUrl={p.sourceUrl} />
          <ShopStack productId={p.id} productName={p.name} top={insets.top + 60} />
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
                  accessibilityLabel={[variantName(v), have ? `Already in ${ownershipLabel[have.status]}` : null]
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
                      {ownershipLabel[have.status]}
                    </AppText>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {needsChoice ? <Notice>{`Choose a ${kind.toLowerCase()} first.`}</Notice> : null}
        </Section>
      ) : null}

      {existing ? (
        <Section>
          <Notice tone="info">{`Already in ${ownershipLabel[existing.status]}.`}</Notice>
          <Button label="Open it" variant="secondary" onPress={() => openItem(existing.id, 'existing')} />
        </Section>
      ) : null}

        {/* Deciding whether you want it: what other people think. */}
        <FromEveryone productId={p.id} productName={p.name} />

        {existing ? null : (
          <View style={styles.center}>
            <TextAction label="Used it up already?" onPress={() => addTo('finished')} disabled={add.isPending} />
          </View>
        )}
      </Screen>

      {existing ? null : (
        <View style={[styles.bar, { paddingBottom: insets.bottom + space.md }]}>
          {add.isError ? <Notice>{toAppError(add.error).message}</Notice> : null}
          <View style={styles.barButtons}>
            <View style={styles.flex}>
              <Button label="I have it" onPress={() => addTo('owned')} loading={adding === 'owned'} disabled={add.isPending} />
            </View>
            <View style={styles.flex}>
              <Button label="I want it" variant="secondary" onPress={() => addTo('wishlist')} loading={adding === 'wishlist'} disabled={add.isPending} />
            </View>
          </View>
        </View>
      )}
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
  heroButton: { position: 'absolute' },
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
  barButtons: { flexDirection: 'row', gap: space.md },
  pressed: { opacity: 0.5 },
});
