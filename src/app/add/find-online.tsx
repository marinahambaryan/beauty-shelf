import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icons';
import { Bottle, GlassShelf, Polaroid } from '@/components/shelf';
import { StandChoice, type StandLook } from '@/components/stand-choice';
import { AppText, Button, Notice, Screen, TopBar } from '@/components/ui';
import { Text } from '@/components/text';
import { findOnline, handOnlineChoice, onlineMessage, shopName, type OnlineFound, type OnlinePhoto } from '@/data/find-online';
import { cutReasonMessage, makeCutout, type CutReason } from '@/data/cutout';
import { useSetPhoto } from '@/data/mutations';
import { applyToNewItem } from '@/data/library';
import { useLibrary } from '@/data/queries';
import { CATEGORIES, type ProductCategory } from '@/domain/library';
import { useAndroidBack } from '@/lib/use-android-back';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { photoFromUrl } from '@/lib/photo-picker';
import { requireSupabase } from '@/lib/supabase';
import { colors, radius, space, text } from '@/theme/tokens';

type Params = {
  brand?: string;
  name?: string;
  shade?: string;
  size?: string;
  category?: string;
  /** The photo already on the form, offered as "Keep my photo". */
  mine?: string;
  /** Opened from a product page ("Find a better photo"): the photo is set on this entry, no shops. */
  itemId?: string;
};

/** The bar with the next step: the button and the space around it, above the home indicator. */
const BAR_HEIGHT = 52 + space.md * 2;

type Step = 'pick' | 'preview' | 'shops';

/** Cut-outs already made on this screen, by photo address, so going back and forth doesn't redo them. */
const cutouts = new Map<string, Promise<{ uri: string | null; base64: string | null; reason: CutReason | null }>>();
const cutoutOf = (url: string) => {
  let made = cutouts.get(url);
  if (!made) {
    made = makeCutout(requireSupabase(), url).then((r) => (r.ok ? { uri: r.uri, base64: r.base64, reason: null } : { uri: null, base64: null, reason: r.reason }));
    cutouts.set(url, made);
  }
  return made;
};

/**
 * Find it online (D81): photos of this product from the web, and shops that sell it. A photo
 * chosen here is the person's own; for a new product it may become the catalogue's too (D87).
 * Shops they keep become links under Where to buy.
 */
export default function FindOnlineScreen() {
  const params = useLocalSearchParams<Params>();
  const brand = (params.brand ?? '').trim();
  const name = (params.name ?? '').trim();
  const shade = (params.shade ?? '').trim();
  const category: ProductCategory = (CATEGORIES as readonly string[]).includes(params.category ?? '') ? (params.category as ProductCategory) : 'other';
  const forItem = Boolean(params.itemId);
  const library = useLibrary();
  const insets = useSafeAreaInsets();
  const entry = forItem ? library.data?.find((e) => e.id === params.itemId) : undefined;
  const setPhoto = useSetPhoto();

  const [found, setFound] = useState<OnlineFound | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<OnlinePhoto | 'mine' | null>(null);
  const [step, setStep] = useState<Step>('pick');
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  // The chosen photo off its background (D85): undefined while it's being made, null if it stays a Polaroid.
  const [cut, setCut] = useState<{ url: string; uri: string | null; base64: string | null; reason: CutReason | null } | null>(null);
  // How it stands, once there's a cut-out to choose (D85): cut out unless they pick the Polaroid.
  const [look, setLook] = useState<StandLook>('cut');

  useEffect(() => {
    if (!brand || !name) return;
    let live = true;
    findOnline(requireSupabase(), { brand, name, shade: shade || null }).then((result) => {
      if (!live) return;
      if (!result.ok) return setError(onlineMessage(result.reason));
      setFound(result.found);
      // The first two shops are kept unless switched off.
      setKept(new Set(result.found.shops.slice(0, 2).map((s) => s.url)));
      if (!result.found.photos.length && params.mine) setPicked('mine');
    });
    return () => {
      live = false;
    };
  }, [brand, name, shade, attempt, params.mine]);

  const previewUrl = step === 'preview' && picked && picked !== 'mine' ? picked.full : null;
  useEffect(() => {
    if (!previewUrl) return;
    let live = true;
    void cutoutOf(previewUrl).then((r) => {
      if (live) setCut({ url: previewUrl, ...r });
    });
    return () => {
      live = false;
    };
  }, [previewUrl]);

  const summary = [brand, name, shade, params.size].filter(Boolean).join(' · ');
  const chosen = picked && picked !== 'mine' ? picked : null;
  const shopsToOffer = forItem ? [] : (found?.shops ?? []).slice(0, 4);
  // The cut-out of the photo chosen now: a data address, null if it stays a Polaroid, undefined while it's made.
  const cutUriNow = chosen && cut?.url === chosen.full ? cut.uri : undefined;


  // Closed while the photo was on its way: nothing is changed, and no other page is closed.
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const finish = async () => {
    if (forItem) {
      if (!entry || !chosen) return goBack('/');
      setLoadingPhoto(true);
      setPhotoError(null);
      try {
        const local = await photoFromUrl(chosen.full).catch(() => photoFromUrl(chosen.thumb));
        if (!live.current) return;
        await setPhoto.mutateAsync({ entry, uri: local.uri, fromShop: true });
        const polaroid = look === 'polaroid' && Boolean(cutUriNow);
        if (polaroid !== entry.showPolaroid) await applyToNewItem(requireSupabase(), entry.id, { show_polaroid: polaroid }).catch(() => undefined);
        if (live.current) goBack('/');
      } catch (e) {
        setPhotoError(toAppError(e).message);
      } finally {
        setLoadingPhoto(false);
      }
      return;
    }
    handOnlineChoice({
      photo: chosen ? chosen.full : null,
      own: picked === 'mine' ? (params.mine ? 'keep' : 'none') : undefined,
      photoThumb: chosen ? chosen.thumb : null,
      shops: shopsToOffer.filter((s) => kept.has(s.url)).map((s) => ({ url: s.url, shop: shopName(s.host) })),
      polaroid: Boolean(chosen && cutUriNow && look === 'polaroid'),
      source: chosen ? { title: chosen.title, page: chosen.page, host: chosen.host } : null,
      // The cut-out made here, so the form shows it instead of making it again (D113).
      cutout: chosen && cut?.url === chosen.full ? { uri: cut.uri, base64: cut.base64, reason: cut.reason } : undefined,
    });
    goBack('/add/manual');
  };

  const next = () => {
    if (step === 'pick') return chosen ? setStep('preview') : shopsToOffer.length ? setStep('shops') : void finish();
    if (step === 'preview') return shopsToOffer.length ? setStep('shops') : void finish();
    void finish();
  };
  const back = () => (step === 'shops' ? setStep(chosen ? 'preview' : 'pick') : step === 'preview' ? setStep('pick') : goBack('/add/manual'));
  useAndroidBack(step !== 'pick', back);

  if (step === 'preview' && chosen) {
    // Neighbours from your own shelf, dimmed, so the photo is seen where it will stand.
    const neighbours = (library.data ?? []).filter((e) => !e.archivedAt && e.ownershipStatus === 'owned' && e.imageUrl && e.id !== params.itemId).slice(0, 3);
    const cutUri = cutUriNow;
    const standsCut = Boolean(cutUri) && look === 'cut';
    return (
      <Screen bottomInset>
        <TopBar onBack={back} title="On your shelf" titleAlign="left" />
        <View style={styles.preview}>
          <GlassShelf height={150}>
            {neighbours.slice(0, 1).map((e) => (
              <View key={e.id} style={styles.dim}>
                <Bottle uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} photoHeight={104} />
              </View>
            ))}
            {standsCut && cutUri ? (
              <Bottle uri={cutUri} category={category} name={name} photoHeight={132} />
            ) : (
              <Polaroid uri={chosen.full} name={name} height={132} />
            )}
            {neighbours.slice(1, 3).map((e) => (
              <View key={e.id} style={styles.dim}>
                <Bottle uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} photoHeight={104} />
              </View>
            ))}
          </GlassShelf>
        </View>
        {cutUri ? (
          <View style={styles.gap}>
            <Text style={styles.question}>How should it stand?</Text>
            <StandChoice cutUri={cutUri} photoUri={chosen.full} name={name} category={category} value={look} onChange={setLook} />
          </View>
        ) : (
          <Text style={styles.small} accessibilityLiveRegion="polite">
            {cutUri === undefined ? 'Taking it off its background…' : cutReasonMessage(cut?.reason ?? 'failed')}
          </Text>
        )}
        <View style={styles.privacy}>
          <Icon name={forItem ? 'lock' : 'info'} size={18} />
          <Text style={styles.privacyText}>
            {forItem
              ? 'This photo is only on your shelf.'
              : 'If this product has no photo in Beauty Shelf yet, others may see this one too. Photos you take are only shared if you say so.'}
          </Text>
        </View>
        {photoError ? <Notice>{photoError}</Notice> : null}
        <Button label="Use this photo" onPress={next} loading={loadingPhoto} />
        <Button label="Try another" variant="secondary" onPress={() => setStep('pick')} disabled={loadingPhoto} />
      </Screen>
    );
  }

  if (step === 'shops') {
    return (
      <Screen bottomInset>
        <TopBar onBack={back} title="Where to buy" titleAlign="left" />
        <AppText variant="bodySoft">
          {shopsToOffer.length === 1 ? 'Found 1 shop selling it.' : `Found ${shopsToOffer.length} shops selling it.`} Keep the ones you
          trust; they show under Where to buy for everyone.
        </AppText>
        <View>
          {shopsToOffer.map((s) => {
            const on = kept.has(s.url);
            const label = shopName(s.host);
            return (
              <View key={s.url} style={styles.shopRow}>
                <View style={styles.shopBadge}>
                  <Text style={styles.shopBadgeText}>{label.slice(0, 2).toUpperCase()}</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.shopName} numberOfLines={1}>
                    {label}
                  </Text>
                  <Text style={styles.small} numberOfLines={1}>
                    {s.host}
                  </Text>
                </View>
                <Switch
                  value={on}
                  onValueChange={(v) =>
                    setKept((k) => {
                      const n = new Set(k);
                      if (v) n.add(s.url);
                      else n.delete(s.url);
                      return n;
                    })
                  }
                  accessibilityLabel={`Keep ${label} under Where to buy`}
                  trackColor={{ false: colors.ledge, true: colors.ink }}
                  thumbColor={colors.ground}
                  ios_backgroundColor={colors.ledge}
                  style={{ alignSelf: 'center' }}
                />
              </View>
            );
          })}
        </View>
        <Button label="Done" onPress={next} />
      </Screen>
    );
  }

  // Fixed at the bottom, in sight however many photos there are.
  const showNext = Boolean(found && (picked || shopsToOffer.length));
  return (
    <View style={styles.root}>
      <Screen bottomInset contentStyle={showNext ? { paddingBottom: insets.bottom + BAR_HEIGHT + space.xl } : undefined}>
        <TopBar onBack={back} title={!forItem ? 'Find it online' : entry && !entry.imageUrl ? 'Find a photo' : 'Find a better photo'} titleAlign="left" />
        <AppText variant="bodySoft">{summary}</AppText>
        {!brand || !name ? <Notice tone="info">Add the brand and name first.</Notice> : null}
        {error ? (
          <View style={styles.gap}>
            <Notice>{error}</Notice>
            <Button label="Try again" variant="secondary" onPress={() => {
                setError(null);
                setFound(null);
                setAttempt((a) => a + 1);
              }} />
          </View>
        ) : null}
        {!found && !error && brand && name ? (
          <View style={styles.loading} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.ink} />
            <Text style={styles.small}>Looking online…</Text>
          </View>
        ) : null}
        {found ? (
          <>
            <Text style={styles.kicker}>PHOTOS</Text>
            {!found.photos.length ? <AppText variant="bodySoft">No photos found for this one.</AppText> : null}
            <View style={styles.grid} accessibilityRole="radiogroup">
              {found.photos.slice(0, 8).map((p) => {
                const sel = chosen?.full === p.full;
                return (
                  <Pressable
                    key={p.full}
                    onPress={() => setPicked(p)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: sel, checked: sel }}
                    accessibilityLabel={`Photo from ${p.host}`}
                    style={styles.cell}
                  >
                    <View style={[styles.tile, sel && styles.tileOn]}>
                      <Image source={{ uri: p.thumb }} style={styles.tileImage} contentFit="contain" transition={120} />
                      {sel ? (
                        <View style={styles.check}>
                          <Icon name="check" size={14} color={colors.ground} strokeWidth={2.6} />
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.small} numberOfLines={1}>{`from ${p.host}`}</Text>
                  </Pressable>
                );
              })}
              {params.mine || !forItem ? (
                <Pressable
                  onPress={() => setPicked('mine')}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: picked === 'mine', checked: picked === 'mine' }}
                  accessibilityLabel={params.mine ? 'Keep my photo' : 'No photo for now'}
                  style={styles.cell}
                >
                  <View style={[styles.tile, styles.mine, picked === 'mine' && styles.tileOn]}>
                    {params.mine ? (
                      <Polaroid uri={params.mine} name={name} height={104} />
                    ) : (
                      <Bottle uri={null} category={category} name={name || 'Product'} scale={0.8} />
                    )}
                  </View>
                  <Text style={styles.small}>{params.mine ? 'Keep my photo' : 'No photo for now'}</Text>
                </Pressable>
              ) : null}
            </View>
          </>
        ) : null}
      </Screen>
      {showNext ? (
        <View style={[styles.bar, { paddingBottom: insets.bottom + space.md }]}>
          <Button label={chosen ? 'Preview this photo' : shopsToOffer.length ? (picked ? 'Next' : 'Skip to the shops') : 'Done'} onPress={next} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ground },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    backgroundColor: colors.ground,
    borderTopWidth: 1,
    borderColor: colors.rule,
  },
  flex: { flex: 1 },
  gap: { gap: space.md },
  loading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xl },
  kicker: { ...text.kicker, color: colors.inkSoft },
  // Two to a row, edge to edge: half the gap is on each side of a cell.
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md, marginHorizontal: -space.md / 2 },
  cell: { width: '50%', paddingHorizontal: space.md / 2, gap: space.xs + 2 },
  tile: {
    height: 150,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.ground,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tileOn: { borderWidth: 2.5, borderColor: colors.ink },
  tileImage: { width: '80%', height: '86%' },
  mine: { borderStyle: 'dashed', borderWidth: 1.5, borderColor: colors.ledge, backgroundColor: 'transparent' },
  check: {
    position: 'absolute',
    right: 8,
    top: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: { paddingTop: space.lg, paddingHorizontal: space.sm, borderRadius: radius.xl, backgroundColor: colors.wash },
  dim: { opacity: 0.45 },
  privacy: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    padding: space.md + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.rule,
  },
  privacyText: { ...text.body, color: colors.ink, flex: 1 },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, borderBottomWidth: 1, borderColor: colors.rule },
  shopBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.ground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopBadgeText: { ...text.caption, color: colors.ink, fontWeight: '700' },
  shopName: { ...text.strong, color: colors.ink },
  small: { ...text.caption, color: colors.inkSoft },
  question: { ...text.strong, color: colors.ink },
});
