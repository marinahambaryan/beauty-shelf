import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';

import { FunctionsFetchError } from '@supabase/supabase-js';

import { Icon } from '@/components/icons';
import { AppText, Button, Notice, Screen, TextField, TopBar } from '@/components/ui';
import { Text } from '@/components/text';
import { catalogImageUrl } from '@/data/images';
import { useLibrary } from '@/data/queries';
import { linkErrorMessage, LinkLookupError, lookupLink, type LinkLookup } from '@/data/links';
import { normaliseLink, siteOf } from '../../../supabase/functions/_shared/product-page';
import { entryByProduct } from '@/domain/duplicates';
import { ownershipLabel } from '@/domain/library';
import { requireSupabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { colors, fonts, radius, space, text } from '@/theme/tokens';

type State =
  | { phase: 'idle' }
  | { phase: 'looking'; site: string }
  | { phase: 'match'; result: LinkLookup }
  | { phase: 'error'; message: string; canAddByHand: boolean };

/** Opens the manual form, filled in with what the page gave (or just the link). */
function openForm(result: LinkLookup | null, typed: string, to: string | undefined, checked = false) {
  // "shop.com/x" or text around the link: the address on its own, or it can't be saved.
  const link = normaliseLink(typed)?.toString() ?? '';
  const p = result?.product;
  router.replace({
    pathname: '/add/manual',
    params: {
      from: 'link',
      ...(to ? { to } : {}),
      ...(result?.sourceUrl || link ? { source: result?.sourceUrl ?? link, site: p?.site ?? siteOf(link) } : {}),
      // They've already said it isn't the one in the catalogue (D69).
      ...(checked ? { checked: '1' } : {}),
      ...(p?.brand ? { brand: p.brand } : {}),
      ...(p?.name ? { name: p.name } : {}),
      ...(p?.variant ? { variant: p.variant } : {}),
      ...(p?.variants.length ? { variants: JSON.stringify(p.variants) } : {}),
      ...(p?.category ? { category: p.category } : {}),
      ...(p?.images.length ? { images: JSON.stringify(p.images.slice(0, 6)) } : {}),
      ...(p?.barcode ? { barcode: p.barcode } : {}),
      ...(result?.missing.length ? { missing: result.missing.join(',') } : {}),
    },
  });
}

/**
 * Add from a link: paste a shop's product page; a server function reads it, then the
 * manual form opens filled in for you to check. A product already in the catalogue is
 * offered instead, so ratings and reviews stay together (DECISIONS.md D34).
 */
export default function AddFromLinkScreen() {
  const params = useLocalSearchParams<{ url?: string; to?: string }>();
  const [link, setLink] = useState(params.url ?? '');
  const [state, setState] = useState<State>({ phase: 'idle' });
  const looking = state.phase === 'looking';
  // You may have the product the link is for already: say so, and open it rather than add a second.
  const library = useLibrary();
  const have = useMemo(() => {
    const id = state.phase === 'match' ? state.result.match?.productId : undefined;
    return id ? (entryByProduct(library.data ?? []).get(id) ?? null) : null;
  }, [library.data, state]);

  // Goes up when the page is closed or the link is changed: an answer for before that opens nothing.
  const turn = useRef(0);
  useEffect(
    () => () => {
      turn.current += 1;
    },
    [],
  );

  const lookUp = async () => {
    const url = link.trim();
    if (!url || looking) return;
    const mine = ++turn.current;
    setState({ phase: 'looking', site: siteOf(/^https?:\/\//i.test(url) ? url : `https://${url}`) || 'the shop' });
    try {
      const result = await lookupLink(requireSupabase(), url);
      if (mine !== turn.current) return;
      if (result.match) setState({ phase: 'match', result });
      else openForm(result, url, params.to);
    } catch (e) {
      if (mine !== turn.current) return;
      if (e instanceof LinkLookupError) {
        setState({ phase: 'error', message: linkErrorMessage(e.code), canAddByHand: e.code !== 'bad_link' });
      } else if (e instanceof FunctionsFetchError) {
        setState({ phase: 'error', message: 'We couldn’t reach Beauty Shelf. Check your connection and try again, or type it in.', canAddByHand: true });
      } else {
        setState({ phase: 'error', message: toAppError(e).message, canAddByHand: false });
      }
    }
  };

  return (
    <Screen card bottomInset>
      <TopBar onBack={() => goBack('/search')} icon="close" backLabel="Close" title="Add from a link" />
      <AppText variant="bodySoft">Paste a product page from any shop or brand site.</AppText>

      <TextField
        label="Link"
        hideLabel
        placeholder="https://"
        value={link}
        onChangeText={(t) => {
          setLink(t);
          if (state.phase !== 'idle') setState({ phase: 'idle' });
        }}
        leading={<Icon name="link" size={18} />}
        autoFocus={!params.url}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="URL"
        returnKeyType="go"
        onSubmitEditing={lookUp}
        editable={!looking}
        maxLength={2000}
      />
      {state.phase !== 'match' ? (
        <Button label="Look it up" onPress={lookUp} loading={looking} disabled={!link.trim()} />
      ) : null}
      {state.phase === 'idle' ? (
        <Text style={styles.small}>We read the shop’s product details. You check them before anything is saved.</Text>
      ) : null}

      {state.phase === 'looking' ? <Looking site={state.site} /> : null}

      {state.phase === 'error' ? (
        <>
          <Notice>{state.message}</Notice>
          {state.canAddByHand ? (
            <Button label="Type it in" variant="secondary" onPress={() => openForm(null, link.trim(), params.to)} />
          ) : null}
        </>
      ) : null}

      {state.phase === 'match' && state.result.match ? (
        <View style={styles.match}>
          <Text style={styles.kicker}>{have ? 'YOU ALREADY ADDED IT' : 'ALREADY IN THE CATALOGUE'}</Text>
          <Text style={styles.title} accessibilityRole="header">
            {have ? `It’s in ${have.archivedAt ? 'Archived' : ownershipLabel[have.ownershipStatus]}` : 'Is it this one?'}
          </Text>
          <View style={styles.card}>
            <View style={styles.thumb}>
              {state.result.match.imagePath ? (
                <Image source={{ uri: catalogImageUrl(state.result.match.imagePath) ?? undefined }} style={styles.thumbImage} contentFit="contain" />
              ) : (
                <Icon name="jar" size={28} strokeWidth={1.4} />
              )}
            </View>
            <View style={styles.flex}>
              <Text style={styles.cardBrand}>{state.result.match.brand}</Text>
              <Text style={styles.cardName}>{state.result.match.name}</Text>
              {have?.variant ? <Text style={styles.cardBrand}>{have.variant}</Text> : null}
            </View>
          </View>
          <Text style={styles.small}>
            {state.result.match.variantId ? 'Same barcode as your link. ' : 'Same brand and name as your link. '}
            {have ? 'Open it, or add another shade, size or a spare.' : 'Adding this one keeps ratings and reviews together.'}
          </Text>
          {have ? <Button label="Open it" onPress={() => router.replace({ pathname: '/item/[id]', params: { id: have.id } })} /> : null}
          <Button
            label={have ? 'Add another one' : 'Add this one'}
            variant={have ? 'secondary' : 'primary'}
            onPress={() => {
              const m = state.result.match!;
              router.replace({ pathname: '/add/[productId]', params: { productId: m.productId, ...(m.variantId ? { variantId: m.variantId } : {}), ...(have ? { another: '1' } : {}) } });
            }}
          />
          <Pressable
            onPress={() => openForm(state.result, link.trim(), params.to, true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
          >
            <Text style={styles.textButtonLabel}>Use the details from my link</Text>
          </Pressable>
        </View>
      ) : null}
    </Screen>
  );
}

/** Placeholder blocks that pulse while the page is read. */
function Looking({ site }: { site: string }) {
  const [pulse] = useState(() => new Animated.Value(0.45));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={styles.looking} accessible accessibilityLabel={`Looking it up on ${site}`} accessibilityLiveRegion="polite">
      <Text style={styles.lookingTitle}>{`Looking it up on ${site}…`}</Text>
      <Animated.View style={[styles.skeletonRow, { opacity: pulse }]}>
        <View style={styles.skPhoto} />
        <View style={styles.skLines}>
          <View style={[styles.skLine, { width: '40%' }]} />
          <View style={[styles.skLine, { width: '85%', height: 18 }]} />
          <View style={[styles.skLine, { width: '60%' }]} />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  small: { ...text.caption, color: colors.inkSoft },
  looking: { gap: space.lg },
  lookingTitle: { ...text.lead, color: colors.ink },
  skeletonRow: { flexDirection: 'row', gap: 14 },
  skPhoto: { width: 96, height: 120, borderRadius: 14, backgroundColor: colors.rule },
  skLines: { flex: 1, gap: 10, paddingTop: 6 },
  skLine: { height: 12, borderRadius: 6, backgroundColor: colors.rule },
  match: { gap: space.md },
  kicker: { ...text.kicker, color: colors.inkSoft },
  title: { ...text.subheading, color: colors.ink, marginTop: -space.sm },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: space.md, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  thumb: { width: 64, height: 80, borderRadius: 12, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbImage: { width: '100%', height: '100%' },
  cardBrand: { ...text.caption, color: colors.inkSoft },
  cardName: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  textButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  textButtonLabel: { ...text.body, color: colors.ink },
  pressed: { opacity: 0.5 },
});
