import { Image } from 'expo-image';
import { zodResolver } from '@hookform/resolvers/zod';
import { router, useFocusEffect, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Switch, View, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { CATEGORY_ICON, Icon } from '@/components/icons';

import { ExistingSheet } from '@/components/existing-sheet';
import { ExpiryRow, LastsPicker, monthsLabel, PackPicker, packLabel } from '@/components/expiry';
import { guessCategory } from '../../../supabase/functions/_shared/product-page';
import { PhotoThumb } from '@/components/photo-field';
import { RatingInput } from '@/components/rating';
import { StatusChoice } from '@/components/status-choice';
import { WhichOneSheet, type WhichOne } from '@/components/which-one-sheet';
import { WhenPicker } from '@/components/when-picker';
import { Bottle, Glass, Polaroid } from '@/components/shelf';
import { StandChoice } from '@/components/stand-choice';
import { cutReasonMessage, makeCutout, type CutReason } from '@/data/cutout';
import { AppText, Button, Chips, Notice, Screen, TextAction, TextField, TopBar } from '@/components/ui';
import { SHELF_CAPACITY } from '@/data/collections';
import { useAddCatalogueFromForm, useAddManually } from '@/data/mutations';
import { supabaseCatalog, type CatalogProduct, type CatalogVariant } from '@/data/catalog';
import { ShadeSheet } from '@/components/shade-sheet';
import { Text, TEXT_GROWS_LITTLE } from '@/components/text';
import { findAllFits, findExisting, type Existing } from '@/data/find-existing';
import { useLibrary, useShelf } from '@/data/queries';
import { normalize, type BrandAndName } from '@/domain/duplicates';
import { extrasPatch, NO_EXTRAS, productLinkSchema, type AddExtras } from '@/domain/add-extras';
import { daysAgoISO, whenLabel } from '@/domain/dates';
import { splitVariant } from '@/domain/variant';
import {
  asksForDate,
  CATEGORIES,
  categoryLabel,
  dateLabel,
  ownershipLabel,
  expiresOn,
  REPURCHASE_INTENTS,
  repurchaseLabel,
  todayISO,
  type ProductCategory,
} from '@/domain/library';
import { personalProductSchema, type PersonalProductForm, type PersonalProductInput } from '@/domain/validation';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { chosenFirst, findNames, findOnline, nameForPhoto, onlineMessage, shopName, takeOnlineChoice, type OnlineFailure, type OnlinePhoto, type PhotoSource } from '@/data/find-online';
import { distinctiveWords, isShortName, type NameCandidate } from '@/domain/product-names';
import { normalize as norm, sameName } from '@/domain/duplicates';
import { packReadMessage, readPack } from '@/data/read-pack';
import { photoFromUrl } from '@/lib/photo-picker';
import { requireSupabase } from '@/lib/supabase';
import { showToast } from '@/lib/toast';
import { useKeepBoth } from '@/lib/use-keep-both';
import { colors, radius, space, text, touchTarget } from '@/theme/tokens';

type Params = {
  name?: string;
  /** Set by Add from a link (app/add/link.tsx), with what the shop's page gave; or by search by photo (app/add/photo.tsx). */
  from?: 'link' | 'photo';
  /** From search by photo: the photo taken, already read. */
  photo?: string;
  /** Already asked "Is it this one?" for this brand and name (D69). */
  checked?: string;
  /** The Profile tab + was pressed on: it's added there unless they choose otherwise. */
  to?: string;
  /** A second one of something they have (lib/another-one.ts). */
  another?: string;
  /** Adding a shade or size that isn't listed: its field is open. */
  ask?: 'shade' | 'size';
  source?: string;
  site?: string;
  brand?: string;
  variant?: string;
  variants?: string;
  category?: string;
  /** The page's photo addresses (JSON), only sent to the catalogue reviewer (D38). */
  images?: string;
  barcode?: string;
  missing?: string;
};

const parseList = (v: string | undefined): string[] => {
  try {
    const list: unknown = v ? JSON.parse(v) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string').slice(0, 30) : [];
  } catch {
    return [];
  }
};

/**
 * Add manually: a product that isn't in the catalogue. It stays private to this person.
 * From a link, it opens filled in with what the shop's page said, the shop's photo
 * (private, like any photo here) and the link, which is saved with the product.
 */
export default function AddManuallyScreen() {
  const params = useLocalSearchParams<Params>();
  const fromLink = params.from === 'link';
  const add = useAddManually();
  const [photo, setPhoto] = useState<string | null>(params.photo ?? null);
  const scroller = useRef<ScrollViewInstance>(null);
  const nameField = useRef<TextInputInstance>(null);
  // From a link, the shop's first photo is kept privately as your photo, shown as a Polaroid
  // until the catalogue has its own (D66). Everything added goes into the catalogue straight away (D81).
  // Shops kept on Find it online, saved under Where to buy (D81).
  // They go with the brand and name they were found for: change those and they no longer count.
  const [shopsFound, setShopsFound] = useState<{ key: string; list: { url: string; shop: string }[] }>({ key: '', list: [] });
  const [fromOnline, setFromOnline] = useState(false);
  // Photos found online by themselves, and the one picked from them (D86).
  const [found, setFound] = useState<{ key: string; photos: OnlinePhoto[]; failed: OnlineFailure | null } | null>(null);
  const [foundAttempt, setFoundAttempt] = useState(0);
  const [pickedOnline, setPickedOnline] = useState<string | null>(null);
  // The page that photo is from: its title is the first full name offered (D112).
  const [pickedSource, setPickedSource] = useState<{ source: PhotoSource; thumb: string | null } | null>(null);
  // Their own photo set aside while a found one is used, so tapping it again brings theirs back.
  const [mineBefore, setMineBefore] = useState<string | null>(null);
  // A found photo's cut-out, made as soon as it's picked so the photo square shows it standing on
  // the glass (D90); saved as is when the product is added. `pending` while it's being made.
  const [formCut, setFormCut] = useState<{ photo: string; pending: boolean; uri: string | null; base64: string | null; reason: CutReason | null } | null>(null);
  const [loadingOnline, setLoadingOnline] = useState(false);
  // The "Yours" answers and the link live outside the form's schema: they're optional extras (D49).
  // As on the wireframe: opened today, lasting 12 months, until you say otherwise.
  // A spare waits in the drawer: not opened, and not on the routine shelf.
  const spare = Boolean(params.another) && !params.ask;
  const [extras, setExtras] = useState<AddExtras>({ ...NO_EXTRAS, opened: spare ? 'no' : 'today' });
  // Which line of the Yours card is open (D55); each one shows its answer until tapped.
  const [openRow, setOpenRow] = useState<Row | null>(null);
  const toggle = (r: Row) => setOpenRow((o) => (o === r ? null : r));
  const [extraErrors, setExtraErrors] = useState<{ openedOn?: string; finishedOn?: string; link?: string }>({});
  const [link, setLink] = useState('');
  const { shelf: routine, data: shelvesRead } = useShelf();
  const onShelf = routine?.items.filter((i) => i.libraryItemId).length ?? 0;
  const shelfFull = onShelf >= SHELF_CAPACITY;
  // Off unless you say so, as when you add from Search: the routine is what you use every day.
  const [toShelf, setToShelf] = useState(false);
  const put = (patch: Partial<AddExtras>) => setExtras((x) => ({ ...x, ...patch }));
  const variants = parseList(params.variants);
  const missing = new Set((params.missing ?? '').split(',').filter(Boolean));
  const startCategory = (CATEGORIES as readonly string[]).includes(params.category ?? '') ? (params.category as ProductCategory) : null;
  // Optional fields stay behind "+" chips until wanted (D55).
  // A shop page or a photo may give one text with both ("Light 30 ml"): shade and size are two fields (D76).
  const startVariant = splitVariant(params.variant);
  const [shown, setShown] = useState({
    shade: Boolean(startVariant.shade) || variants.length > 1 || params.ask === 'shade',
    size: Boolean(startVariant.size) || params.ask === 'size',
    link: false,
    note: false,
  });
  // The cursor goes to the field that was asked for, not to one filled in from a photo or a page.
  const [asked, setAsked] = useState<keyof typeof shown | null>(
    params.ask === 'shade' && !params.variant && variants.length < 2 ? 'shade' : params.ask === 'size' && !startVariant.size ? 'size' : null,
  );
  const open = (field: keyof typeof shown) => {
    setAsked(field);
    setShown((v) => ({ ...v, [field]: true }));
  };
  // The category follows the name until it's picked by hand (or came from the shop).
  const [catTouched, setCatTouched] = useState(Boolean(startCategory));
  // The same, for a pack still being read when the category is picked.
  const catPicked = useRef(Boolean(startCategory));
  const [catOpen, setCatOpen] = useState(false);
  // Which of the page's shades or sizes was picked (its text, as the shop wrote it).
  const [pageChoice, setPageChoice] = useState<string | null>(variants.includes(params.variant ?? '') ? (params.variant ?? null) : null);

  const { control, handleSubmit, setValue, getValues, formState } = useForm<PersonalProductForm, unknown, PersonalProductInput>({
    resolver: zodResolver(personalProductSchema),
    defaultValues: {
      brand: params.brand ?? '',
      name: params.name ?? '',
      shade: startVariant.shade ?? '',
      size: startVariant.size ?? '',
      // Other until the name says more: a wrong guess (Makeup) went unnoticed.
      category: startCategory ?? guessCategory(params.name) ?? 'other',
      status: params.to === 'wishlist' || params.to === 'finished' ? params.to : 'owned',
      notes: '',
    },
  });
  const [category, name, status, brand] = useWatch({ control, name: ['category', 'name', 'status', 'brand'] });
  // Makeup almost always has a shade: its field is open from the start (D81).
  const shadeShown = shown.shade || category === 'makeup';
  const shops = shopsFound.key === keyOf({ brand: brand ?? '', name: name ?? '' }) ? shopsFound.list : [];

  // False once the page is left: an answer that comes later must not add or open anything.
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  // Goes up each time a photo is chosen or removed, so one still loading can't replace a newer choice.
  const photoTurn = useRef(0);
  // The same for reading the pack: only their latest own photo fills in the form.
  const packTurn = useRef(0);

  // The shop's photo, loaded once when the form opens from a link (D66). Replace or remove it like any photo.
  const shopImage = fromLink ? (parseList(params.images)[0] ?? null) : null;
  const [fromShop, setFromShop] = useState(false);
  // Chosen on Find it online's "How should it stand?" (D85): the found photo as a Polaroid, not cut out.
  const [polaroid, setPolaroid] = useState(false);
  // Off until they say yes: their own photo becomes the catalogue photo only with consent (D70).
  const [sharePhoto, setSharePhoto] = useState(false);
  const canSharePhoto = Boolean(photo && !fromShop);
  useEffect(() => {
    if (!shopImage) return;
    let current = true;
    photoFromUrl(shopImage)
      .then((p) => {
        // They chose a photo while it loaded: theirs stays, and stays theirs (never marked as the shop's).
        if (!current || photoTurn.current) return;
        setPhoto(p.uri);
        setFromShop(true);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [shopImage]);

  // Reading the pack from your photo (D65): fills in only what's still empty; you edit the rest.
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [filledFromPhoto, setFilledFromPhoto] = useState(false);
  // Arrived from Add with a photo with nothing matching (D75): say why this form opened.
  const fromPhoto = params.from === 'photo' && Boolean(params.brand || params.name);

  // Their own photo when Find it online was opened, to go back to it.
  const ownBefore = useRef<string | null>(null);
  // Back from Find it online (D81): the photo chosen there becomes your private Polaroid, and the shops kept go with it.
  useFocusEffect(
    useCallback(() => {
      const choice = takeOnlineChoice();
      if (!choice) return;
      setShopsFound({ key: keyOf({ brand: getValues('brand') ?? '', name: getValues('name') ?? '' }), list: choice.shops });
      if (choice.own) {
        // "Keep my photo" or "No photo for now": whatever was found or came from the shop goes.
        photoTurn.current += 1;
        setPhoto(choice.own === 'keep' ? ownBefore.current : null);
        setFromShop(false);
        setFromOnline(false);
        setPolaroid(false);
        setPickedOnline(null);
        setPickedSource(null);
        setMineBefore(null);
        setFormCut(null);
        return;
      }
      if (!choice.photo) return;
      const turn = ++photoTurn.current;
      setMineBefore(ownBefore.current);
      setPolaroid(Boolean(choice.polaroid));
      setPickedOnline(choice.photo);
      setPickedSource(choice.source ? { source: choice.source, thumb: choice.photoThumb } : null);
      setLoadingOnline(true);
      const thumb = choice.photoThumb;
      photoFromUrl(choice.photo)
        .catch((e: unknown) => (thumb ? photoFromUrl(thumb) : Promise.reject(e)))
        .then((p) => {
          if (turn !== photoTurn.current) return;
          setPhoto(p.uri);
          setFromShop(true);
          setFromOnline(true);
          setReadError(null);
          setFilledFromPhoto(false);
          // Show it as it will stand (D113): the cut-out made on Find it online, else make it now.
          const made = choice.cutout;
          if (made) {
            setFormCut({ photo: p.uri, pending: false, uri: made.uri, base64: made.base64, reason: made.uri ? null : made.reason });
            return;
          }
          setFormCut({ photo: p.uri, pending: true, uri: null, base64: null, reason: null });
          void makeCutout(requireSupabase(), p.uri).then((r) =>
            setFormCut((c) =>
              c?.photo !== p.uri
                ? c
                : r.ok
                  ? { photo: p.uri, pending: false, uri: r.uri, base64: r.base64, reason: null }
                  : { photo: p.uri, pending: false, uri: null, base64: null, reason: r.reason },
            ),
          );
        })
        .catch(() => setReadError('We couldn’t load that photo. Try another one.'))
        .finally(() => setLoadingOnline(false));
    }, [getValues]),
  );
  // Found online, by itself (D86): a few photos once brand and name are in, a second after typing
  // stops. Shown with their own photo too (often a quick snap of the pack, D65): a cleaner one may
  // suit the shelf better. Short names ("Lips") too: the photos help tell which one it is, and
  // Add still asks "Which one is it?" (D82). Not when the shop's photo came with a link.
  const foundBrand = (brand ?? '').trim();
  const foundName = (name ?? '').trim();
  const foundKey = `${foundBrand.toLowerCase()}|${foundName.toLowerCase()}`;
  const shopPhoto = fromShop && Boolean(photo) && !pickedOnline;
  const searchable = foundBrand.length >= 2 && foundName.length >= 2 && !shopPhoto;
  useEffect(() => {
    if (!searchable || found?.key === foundKey) return;
    // An answer for a name since changed is dropped, or it would hide the new one's photos.
    let current = true;
    const timer = setTimeout(() => {
      void findOnline(requireSupabase(), { brand: foundBrand, name: foundName }).then((r) => {
        if (current) setFound({ key: foundKey, photos: r.ok ? r.found.photos.slice(0, 3) : [], failed: r.ok ? null : r.reason });
      });
    }, 1000);
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- searched again only when the key changes, or on Look again
  }, [searchable, foundKey, foundAttempt]);
  const foundNow = found?.key === foundKey ? found : null;
  // The section takes its room as soon as there's a brand and name to look up, and keeps it whatever
  // the search finds: photos that came in seconds later pushed the buttons away under your finger.
  // With a photo they took themselves it always shows (D86): a snap of the pack is when it helps most.
  const cutNow = formCut && formCut.photo === photo ? formCut : null;
  const tookPhoto = (Boolean(photo) && !fromShop) || Boolean(pickedOnline && mineBefore);
  const showFound = searchable && Boolean(foundNow?.photos.length);
  const showFoundBox = searchable || (tookPhoto && !shopPhoto && !reading);
  const lookAgain = () => {
    setFound(null);
    setFoundAttempt((a) => a + 1);
  };
  const pickFound = (p: OnlinePhoto) => {
    const turn = ++photoTurn.current;
    if (pickedOnline === p.full) {
      setPhoto(mineBefore);
      setFromShop(false);
      setFromOnline(false);
      setPickedOnline(null);
      setPickedSource(null);
      setMineBefore(null);
      setFormCut(null);
      return;
    }
    if (!pickedOnline) setMineBefore(photo && !fromShop ? photo : null);
    setLoadingOnline(true);
    photoFromUrl(p.full)
      .catch(() => photoFromUrl(p.thumb))
      .then((x) => {
        if (turn !== photoTurn.current) return;
        setPhoto(x.uri);
        setFromShop(true);
        setFromOnline(true);
        setPolaroid(false);
        setPickedOnline(p.full);
        setPickedSource({ source: { title: p.title, page: p.page, host: p.host }, thumb: p.thumb });
        setReadError(null);
        setFilledFromPhoto(false);
        setFormCut({ photo: x.uri, pending: true, uri: null, base64: null, reason: null });
        void makeCutout(requireSupabase(), x.uri).then((r) =>
          setFormCut((c) =>
            c?.photo !== x.uri
              ? c
              : r.ok
                ? { photo: x.uri, pending: false, uri: r.uri, base64: r.base64, reason: null }
                : { photo: x.uri, pending: false, uri: null, base64: null, reason: r.reason },
          ),
        );
      })
      .catch(() => setReadError('We couldn’t load that photo. Try another one.'))
      .finally(() => setLoadingOnline(false));
  };
  const openFindOnline = () => {
    const v = getValues();
    ownBefore.current = photo && !fromShop ? photo : mineBefore;
    router.push({
      pathname: '/add/find-online',
      params: {
        brand: v.brand ?? '',
        name: v.name ?? '',
        shade: v.shade ?? '',
        size: v.size ?? '',
        category: v.category,
        ...(ownBefore.current ? { mine: ownBefore.current } : {}),
      },
    });
  };

  // Already there? (D69) Checked after reading a photo and before saving. Once you choose to add
  // your own for a brand and name, it isn't asked again.
  const library = useLibrary();
  const [existing, setExisting] = useState<Existing | null>(null);
  // "Which one is it?" after Add (D82): a short name, or only a close fit.
  const [which, setWhich] = useState<WhichOne | null>(null);
  const [checking, setChecking] = useState(false);
  // Which look-up of full names the sheet is waiting for. Closing it, or choosing, moves this on.
  const nameTurn = useRef(0);
  const wantsAnother = useRef(Boolean(params.another));
  const keepBoth = useKeepBoth();
  const answered = useRef<string | null>(params.checked ? keyOf({ brand: params.brand ?? '', name: params.name ?? '' }) : null);
  const submitAfter = useRef(false);
  const formQuery = (): BrandAndName => ({ brand: getValues('brand') ?? '', name: getValues('name') ?? '' });
  const lookFor = async (q: BrandAndName) => (answered.current === keyOf(q) ? null : findExisting(requireSupabase(), library.data ?? [], q));
  const onPhoto = (uri: string | null) => {
    photoTurn.current += 1;
    const turn = ++packTurn.current;
    setPhoto(uri);
    setFromShop(false);
    setPolaroid(false);
    setPickedOnline(null);
    setPickedSource(null);
    setMineBefore(null);
    setFormCut(null);
    setFromOnline(false);
    setFilledFromPhoto(false);
    setReadError(null);
    setReading(Boolean(uri));
    if (!uri) return;
    readPack(requireSupabase(), uri)
      .then((result) => {
        // Another photo since, or none: what this one says no longer counts.
        if (turn !== packTurn.current) return;
        if (!result.ok) return setReadError(packReadMessage(result.reason));
        const read = result.read;
        let filled = false;
        const fill = (field: 'brand' | 'name' | 'shade' | 'size', value: string | null) => {
          if (!value || (getValues(field) ?? '').trim()) return;
          setValue(field, value, { shouldDirty: true });
          filled = true;
        };
        fill('brand', read.brand);
        fill('name', read.name);
        const readVariant = splitVariant(read.variant);
        if (readVariant.shade && !(getValues('shade') ?? '').trim()) {
          fill('shade', readVariant.shade);
          setShown((v) => ({ ...v, shade: true }));
        }
        if (readVariant.size && !(getValues('size') ?? '').trim()) {
          fill('size', readVariant.size);
          setShown((v) => ({ ...v, size: true }));
        }
        // The category read off the pack; else guessed from the name we read.
        const readCategory = read.category ?? (read.name ? guessCategory([read.brand, read.name].filter(Boolean).join(' ')) : null);
        if (readCategory && !catPicked.current) {
          setValue('category', readCategory);
          filled = true;
        }
        if (!filled) setReadError('We couldn’t read the name on this photo. Type the brand and name.');
        setFilledFromPhoto(filled);
        if (filled) {
          void lookFor(formQuery()).then((found) => {
            if (!found || turn !== packTurn.current) return;
            submitAfter.current = false;
            setExisting(found);
          });
        }
      })
      .finally(() => {
        if (turn === packTurn.current) setReading(false);
      });
  };

  // Built when pressed (not during render), so the duplicate check can read its refs.
  type Over = { brand?: string; shade?: string | null; size?: string | null; name?: string; photo?: string | null; fromShop?: boolean; shops?: { url: string; shop: string }[]; shortName?: boolean };
  const onSubmit = (skipCheck = false, over: Over = {}) =>
    handleSubmit(async (formValues) => {
    // "toner" is saved as "Toner": only all-lower-case text gets a capital, anything else stays as typed.
    const cap = (t: string) => (t && t === t.toLowerCase() ? t.charAt(0).toUpperCase() + t.slice(1) : t);
    const named = {
      ...formValues,
      ...(over.name ? { name: over.name } : {}),
      ...(over.brand ? { brand: over.brand } : {}),
      ...(over.shade !== undefined ? { shade: over.shade ?? '' } : {}),
      ...(over.size !== undefined ? { size: over.size ?? '' } : {}),
    };
    const values = { ...named, brand: cap(named.brand.trim()), name: cap(named.name.trim()) };
    const usePhoto = over.photo !== undefined ? over.photo : photo;
    const useFromShop = over.fromShop ?? fromShop;
    const useShops = over.shops ?? shops;
    const { patch, errors } = extrasPatch(values.status, { ...extras, lastsMonths: lasts });
    const typedLink = fromLink ? { success: true as const, data: params.source ?? null } : productLinkSchema.safeParse(link);
    const linkError = typedLink.success ? undefined : typedLink.error.issues[0]?.message;
    setExtraErrors({ ...errors, link: linkError });
    if (errors.openedOn) setOpenRow('opened');
    else if (errors.finishedOn) setOpenRow('used');
    if (errors.openedOn || errors.finishedOn || linkError) return;
    setChecking(true);
    const found = skipCheck ? null : await lookFor({ brand: values.brand, name: values.name }).finally(() => setChecking(false));
    setChecking(false);
    if (!live.current) return;
    // A short name ("toner") only says what kind it is: never the same product as anything (D82).
    const short = !skipCheck && isShortName(values.name);
    if (found && !found.loose && !short) {
      submitAfter.current = true;
      setExisting(found);
      return;
    }
    // A short name or only a close fit: ask which one it is, with everything of that brand that
    // fits and, for a short name, full names from shop pages.
    if (!skipCheck && (found?.loose || short)) {
      setChecking(true);
      const closes = short
        ? await findAllFits(requireSupabase(), library.data ?? [], { brand: values.brand, name: values.name }).finally(() => setChecking(false))
        : found
          ? [found]
          : [];
      setChecking(false);
      if (!live.current) return;
      const nameOf = (c: Existing) => (c.kind === 'library' ? c.entry.name : c.product.name);
      const brandOf = (c: Existing) => (c.kind === 'library' ? c.entry.brand : c.product.brand);
      const ask: WhichOne = {
        // Beauty Shelf's spelling when it already has the brand ("Round Lab", not "roundlab").
        brand: ((closes[0] && brandOf(closes[0])) || values.brand).trim(),
        typed: values.name.trim(),
        category: values.category,
        closes,
        names: short ? null : [],
        where:
          values.status === 'finished'
            ? `Empties, used up ${lowerStart(whenLabel(
                extras.usedUp === 'today' ? todayISO() : extras.usedUp === 'week' ? daysAgoISO(7) : /^\d{4}-\d{2}-\d{2}$/.test(extras.finishedOn) ? extras.finishedOn : todayISO(),
              ))}`
            : ownershipLabel[values.status],
      };
      setWhich(ask);
      const turn = ++nameTurn.current;
      if (short) {
        // Leave what Beauty Shelf already has out of the search, so the brand's others show up,
        // and never offer as "found online" a product that's already here.
        const known = closes.map(nameOf);
        // Only the best-known one's word: more and too little is left to find.
        const exclude = known.length ? distinctiveWords(known[0]!, ask.typed).slice(0, 1) : [];
        void findNames(requireSupabase(), { brand: ask.brand, name: ask.typed, shade: values.shade || null, exclude }).then((found) => {
          // The sheet was closed, something was chosen, or the page was left: nothing is added.
          if (turn !== nameTurn.current || !live.current) return;
          // The chosen photo's own page names it first (D112).
          const fromPhoto = pickedOnline && pickedSource ? nameForPhoto(pickedSource.source, { full: pickedOnline, thumb: pickedSource.thumb }, ask.brand, ask.typed) : null;
          const names = chosenFirst(found, fromPhoto).filter((n) => !known.some((k) => sameName(n.name, k)));
          // Nothing here and nothing online: "Keep what you typed" would be the only choice, so it's added.
          if (!closes.length && !names.length) {
            setWhich(null);
            void onSubmit(true, { shortName: true });
            return;
          }
          setWhich((w) => w && { ...w, names });
        });
      }
      return;
    }
    add.mutate(
      {
        ...values,
        photoUri: usePhoto,
        // A shop's or a found photo: it may become the catalogue's if there's none yet (D87).
        imageFromShop: useFromShop && Boolean(usePhoto),
        sourceUrl: typedLink.success ? typedLink.data : null,
        patch: polaroid && useFromShop && usePhoto === photo ? { ...patch, show_polaroid: true } : patch,
        cutoutBase64: useFromShop && usePhoto && cutNow?.photo === usePhoto ? cutNow.base64 : null,
        routine:
          values.status === 'owned' && toShelf && !shelfFull
            ? { shelfId: routine?.id ?? null }
            : undefined,
        // Straight into the catalogue (D81), as part of saving: it happens even if they leave the page meanwhile.
        catalogue: {
          pageImages: fromLink ? parseList(params.images).slice(0, 6) : [],
          barcode: fromLink ? (params.barcode ?? null) : null,
          sharePhoto: Boolean(usePhoto) && !useFromShop && sharePhoto,
          links: useShops,
          shortName: over.shortName ?? false,
        },
      },
      {
        onSuccess: ({ id, partial }) => {
          // They said they want two: Home doesn't ask about it.
          if (wantsAnother.current) keepBoth(id);
          leave(() => router.replace({ pathname: '/item/[id]', params: { id, added: '1', ...(partial ? { partial: '1' } : {}) } }));
        },
      },
    );
  }, (missed) => {
    // Brand and name are at the top, out of sight from the button: go to them, or nothing seems to happen.
    if (missed.brand || missed.name) scroller.current?.scrollTo({ y: 0, animated: true });
  })();
  // A full name found online (D82): its name, its photo as their private Polaroid (unless they took
  // their own), the shops it was found on; then it's added.
  const pickName = async (n: NameCandidate) => {
    photoTurn.current += 1;
    setValue('name', n.name, { shouldDirty: true });
    // The brand as shops write it ("Round Lab"), unless Beauty Shelf already knows the brand: then
    // its spelling wins anyway when it joins the catalogue.
    if (n.brand) setValue('brand', n.brand, { shouldDirty: true });
    let uri = photo;
    let mine = !fromShop;
    if (!photo && n.photo) {
      setLoadingOnline(true);
      const picked = await photoFromUrl(n.photo)
        .catch(() => (n.photoThumb ? photoFromUrl(n.photoThumb) : Promise.reject(new Error('no photo'))))
        .catch(() => null);
      setLoadingOnline(false);
      if (!live.current) return;
      if (picked) {
        uri = picked.uri;
        mine = false;
        setPhoto(picked.uri);
        setFromShop(true);
        setFromOnline(true);
      }
    }
    const kept = n.shops.slice(0, 3).map((s) => ({ url: s.url, shop: shopName(s.host) }));
    const key = keyOf({ brand: n.brand ?? getValues('brand') ?? '', name: n.name });
    setShopsFound({ key, list: kept });
    answered.current = key;
    void onSubmit(true, { name: n.name, ...(n.brand ? { brand: n.brand } : {}), photo: uri, fromShop: !mine && Boolean(uri), shops: kept });
  };
  // A Beauty Shelf product picked in "Which one is it?" (D83): added with what the form already
  // says (where it goes, dates, rating, note, photo, routine shelf); nothing is asked twice.
  const addFromForm = useAddCatalogueFromForm();
  const [shadeFor, setShadeFor] = useState<CatalogProduct | null>(null);
  const addVariantFromForm = (variant: CatalogVariant) => {
    const v = getValues();
    const { patch } = extrasPatch(v.status, { ...extras, lastsMonths: extras.lastsMonths });
    addFromForm.mutate(
      {
        variantId: variant.id,
        status: v.status,
        notes: v.notes?.trim() || null,
        patch: polaroid && fromShop && photo ? { ...patch, show_polaroid: true } : patch,
        photoUri: photo,
        photoFromShop: fromShop,
        photoCutout: fromShop && cutNow ? cutNow.base64 : null,
        routine:
          v.status === 'owned' && toShelf && !shelfFull
            ? { shelfId: routine?.id ?? null }
            : undefined,
      },
      {
        onSuccess: (r) => {
          // Links and shared photos only go with a new product, so say what was left behind.
          const left = [fromLink || link.trim() ? 'link' : null, shops.length ? 'shops' : null, canSharePhoto && sharePhoto ? 'photo' : null].filter(Boolean);
          if (r.created && left.length) {
            showToast(`Beauty Shelf already has this product, so your ${left.join(' and ')} ${left.length === 1 && left[0] !== 'shops' ? 'wasn’t' : 'weren’t'} added to its page.`);
          }
          leave(() =>
            router.replace({
              pathname: '/item/[id]',
              params: { id: r.libraryItemId, [r.created ? 'added' : 'existing']: '1', ...(r.partial ? { partial: '1' } : {}) },
            }),
          );
        },
      },
    );
  };
  const [pickFailed, setPickFailed] = useState(false);
  const pickCatalogue = async (productId: string) => {
    setPickFailed(false);
    setChecking(true);
    const product = await supabaseCatalog(requireSupabase())
      .getProduct(productId)
      .catch(() => null)
      .finally(() => setChecking(false));
    if (!live.current) return;
    // Couldn't be loaded: stay here, with everything typed.
    if (!product) return setPickFailed(true);
    const real = product.variants.filter((x) => !x.isDefault);
    const plain = product.variants.find((x) => x.isDefault);
    // The shade or size typed on the form, if it's one of them.
    const typed = [getValues('shade'), getValues('size')].map((t) => norm(t ?? '')).filter(Boolean);
    // No shades or sizes, and none typed: nothing to ask. (One listed shade still asks: theirs may not be listed.)
    if (!real.length && plain && !typed.length) return addVariantFromForm(plain);
    const match = typed.length
      ? real.find((x) => typed.every((t) => [x.shadeName, x.sizeLabel, x.label].some((y) => y && norm(y) === t)) || norm(x.label ?? '') === typed.join(' '))
      : undefined;
    if (match) return addVariantFromForm(match);
    // A shade or size Beauty Shelf doesn't list yet: added as a new one of this product, no question.
    if (typed.length) return addAsNewShade(product, getValues('shade') ?? null, getValues('size') ?? null);
    setShadeFor(product);
  };
  // Saved like a product typed in, under the catalogue product's exact name: joining the catalogue
  // puts it on that product with this shade or size (add_to_catalogue), or none.
  const addAsNewShade = (product: CatalogProduct, shade: string | null, size: string | null) => {
    answered.current = keyOf({ brand: product.brand, name: product.name });
    void onSubmit(true, { brand: product.brand, name: product.name, shade, size });
  };
  const pickClose = (close: Existing) =>
    close.kind === 'library' ? openMine(close.entry.id) : void pickCatalogue(close.product.productId);
  const openMine = (id: string) => leave(() => router.replace({ pathname: '/item/[id]', params: { id } }));

  // Back or a swipe with something filled in asks first; saving carries on by itself, so it doesn't.
  // Not on web, where there's no Alert to answer.
  const [leaving, setLeaving] = useState(false);
  const busy = add.isPending || addFromForm.isPending;
  const filledIn = formState.isDirty || Boolean(photo && !fromShop && photo !== params.photo);
  const allowLeave = usePreventRemove(process.env.EXPO_OS !== 'web' && filledIn && !busy && !leaving, ({ repeat }) =>
    Alert.alert('Leave without adding it?', 'What you filled in won’t be kept.', [
      { text: 'Stay', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]),
  );
  const leave = (go: () => void) => {
    setLeaving(true);
    allowLeave();
    go();
  };

  // No guess: After opening stays empty until the person sets it from their pack's jar (23 Nov).
  const lasts = extras.lastsMonths;
  const openedOn = extras.opened === 'today' ? todayISO() : extras.opened === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(extras.openedOn) ? extras.openedOn : null;
  const bestBefore = expiresOn(openedOn, lasts, extras.packOn);
  const finishedOn = /^\d{4}-\d{2}-\d{2}$/.test(extras.finishedOn) ? extras.finishedOn : null;
  // When it was used up, as a date for the picker (D67).
  const usedOn = extras.usedUp === 'today' ? todayISO() : extras.usedUp === 'week' ? daysAgoISO(7) : finishedOn;

  return (
    <Screen bottomInset ref={scroller}>
      <TopBar onBack={() => goBack('/search')} title="New product" titleAlign="left" />
      {fromPhoto ? <Notice tone="info">Not in Beauty Shelf yet. We filled this in from your photo: check it and add it.</Notice> : null}
      {fromLink ? (
        <>
          {params.source ? (
            <Pressable
              onPress={() => Linking.openURL(params.source!).catch(() => undefined)}
              accessibilityRole="link"
              accessibilityLabel={`From ${params.site ?? 'the shop'}. Opens the page.`}
              style={({ pressed }) => [styles.source, pressed && styles.pressed]}
            >
              <Icon name="link" size={14} />
              <Text style={styles.sourceLabel}>{`From ${params.site ?? 'the shop'}`}</Text>
            </Pressable>
          ) : null}
          {missing.size ? (
            <Notice tone="info">{'This shop only shared part of the details. Fill in the rest.'}</Notice>
          ) : null}
        </>
      ) : null}

      {/* A small photo beside Brand and Name, like a contact card (D55). */}
      <View style={styles.product}>
        <PhotoThumb
          uri={photo}
          onChange={onPhoto}
          busy={add.isPending && Boolean(photo)}
          placeholder={<Bottle uri={null} category={category} name={name || 'Product'} scale={0.9} />}
          onFindOnline={(brand ?? '').trim() && (name ?? '').trim() ? openFindOnline : undefined}
          display={
            photo && cutNow ? (
              // How the found photo will stand (D90): cut out on the glass, or as a Polaroid.
              <View style={styles.standing} accessible={false}>
                <View style={[styles.standingItem, cutNow.pending && styles.standingWait]}>
                  {cutNow.uri && !polaroid ? (
                    <Bottle uri={cutNow.uri} category={category} name={name || 'Product'} photoHeight={96} />
                  ) : (
                    <Polaroid uri={photo} name={name || 'Product'} height={92} />
                  )}
                </View>
                <Glass />
                {cutNow.pending ? <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.standingNote}>Cutting out…</Text> : null}
              </View>
            ) : undefined
          }
        />
        <View style={styles.names}>
          <Controller
            control={control}
            name="brand"
            render={({ field, fieldState }) => (
              <TextField
                label="Brand"
                autoCorrect={false}
                hint={missing.has('brand') && !field.value ? 'We couldn’t read the brand.' : undefined}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
                autoCapitalize="words"
                maxLength={120}
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={() => nameField.current?.focus()}
              />
            )}
          />
          <Controller
            control={control}
            name="name"
            render={({ field, fieldState }) => (
              <TextField
                ref={nameField}
                label="Product name"
                autoCorrect={false}
                hint={missing.has('name') && !field.value ? 'We couldn’t read the name.' : undefined}
                value={field.value}
                onChangeText={(v) => {
                  field.onChange(v);
                  const guess = catTouched ? null : guessCategory(v);
                  if (guess) setValue('category', guess);
                }}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
                autoCapitalize="sentences"
                maxLength={200}
                multiline
                // One line, growing with a long name; a multiline box starts as tall as a review.
                style={styles.nameInput}
                blurOnSubmit
                returnKeyType="done"
              />
            )}
          />
        </View>
      </View>
      {reading ? (
        <View style={styles.readRow} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colors.ink} />
          <Text style={styles.small}>Reading the pack…</Text>
        </View>
      ) : readError && photo ? (
        <Text style={styles.small} accessibilityLiveRegion="polite">
          {readError}
        </Text>
      ) : filledFromPhoto ? (
        <Text style={styles.small} accessibilityLiveRegion="polite">
          Filled in from your photo. Check it and change anything that’s off.
        </Text>
      ) : null}
      {loadingOnline ? (
        <View style={styles.readRow} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colors.ink} />
          <Text style={styles.small}>Getting the photo…</Text>
        </View>
      ) : null}
      {fromShop && photo ? (
        <Text style={styles.small}>
          {fromOnline
            ? 'The photo you found. If this product has no photo in Beauty Shelf yet, others may see this one too.'
            : 'The shop’s photo. If this product has no photo in Beauty Shelf yet, others may see this one too.'}
        </Text>
      ) : null}

      {/* Found online, by itself (D86): once brand and name are in and there's no photo of their
          own, a few photos found online show here. Tap one to use it; More for the rest and shops. */}
      {showFoundBox ? (
        <View style={styles.found}>
          <View style={styles.foundHead}>
            <Icon name="search" size={15} color={colors.inkSoft} />
            <Text style={styles.kicker}>FOUND ONLINE</Text>
          </View>
          {!searchable ? (
            <Text style={styles.small}>Add the brand and name to look for a cleaner photo online.</Text>
          ) : !foundNow ? (
            <>
              <View style={styles.foundRow} accessible={false}>
                {[0, 1, 2, 3].map((i) => (
                  <View key={i} style={styles.foundCell}>
                    <View style={[styles.foundTile, styles.foundMore]} />
                    <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.foundHost}>
                      {' '}
                    </Text>
                  </View>
                ))}
              </View>
              <View style={[styles.readRow, styles.foundSays]} accessibilityLiveRegion="polite">
                <ActivityIndicator size="small" color={colors.ink} />
                <Text style={styles.small}>Looking online…</Text>
              </View>
            </>
          ) : !foundNow.photos.length ? (
            <View style={styles.foundEmpty}>
              <Text style={[styles.small, styles.flex]}>
                {foundNow.failed ? onlineMessage(foundNow.failed) : 'No photos found for this name. Check the brand and name, or look again.'}
              </Text>
              <TextAction label="Look again" onPress={lookAgain} />
            </View>
          ) : null}
          {showFound && foundNow ? (
            <>
              <View style={styles.foundRow} accessibilityRole="radiogroup">
                {foundNow.photos.map((p) => {
              const on = pickedOnline === p.full;
              return (
                <Pressable
                  key={p.full}
                  onPress={() => pickFound(p)}
                  disabled={loadingOnline}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on }}
                  accessibilityLabel={`Photo from ${p.host}`}
                  style={({ pressed }) => [styles.foundCell, pressed && styles.pressed]}
                >
                  <View style={[styles.foundTile, on && styles.foundTileOn]}>
                    <Image source={{ uri: p.thumb }} style={styles.foundImage} contentFit="contain" transition={120} />
                  </View>
                  <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.foundHost} numberOfLines={1}>
                    {p.host.replace(/^www\./, '')}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={openFindOnline}
              accessibilityRole="button"
              accessibilityLabel="More photos, and shops that sell it"
              style={({ pressed }) => [styles.foundCell, pressed && styles.pressed]}
            >
              <View style={[styles.foundTile, styles.foundMore]}>
                <View style={styles.foundMoreLine}>
                  <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.shareTitle}>More</Text>
                  <Icon name="chevronRight" size={14} />
                </View>
                <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.foundHost}>and shops</Text>
              </View>
            </Pressable>
          </View>
          {pickedOnline && (cutNow?.uri || cutNow?.pending) ? (
            <View style={styles.standChoice}>
              <Text style={styles.shareTitle}>How should it stand?</Text>
              {cutNow.uri ? (
                <StandChoice
                  small
                  cutUri={cutNow.uri}
                  photoUri={photo ?? ''}
                  name={name || 'Product'}
                  category={category}
                  value={polaroid ? 'polaroid' : 'cut'}
                  onChange={(look) => setPolaroid(look === 'polaroid')}
                />
              ) : (
                // Its room, while the cut-out is being made.
                <View style={styles.standWait}>
                  <ActivityIndicator size="small" color={colors.ink} />
                </View>
              )}
            </View>
          ) : null}
          <Text style={[styles.small, styles.foundSays]} accessibilityLiveRegion="polite">
            {pickedOnline && cutNow?.pending
              ? 'Taking it off its background…'
              : pickedOnline && cutNow?.reason
                ? `${cutReasonMessage(cutNow.reason)} Tap it again to remove it.`
                : pickedOnline
              ? mineBefore
                ? 'Using this photo. Tap it again to go back to yours.'
                : 'Using this photo. Tap it again to remove it.'
              : photo
                ? 'A cleaner photo for your shelf? Tap one to use it instead of yours.'
                : 'Tap one to use it. You can still take your own.'}
          </Text>
            </>
          ) : null}
        </View>
      ) : null}
      {shops.length ? <Text style={styles.small}>{`Where to buy: ${shops.map((x) => x.shop).join(', ')}`}</Text> : null}
      {fromLink && !photo ? (
        <Text style={styles.small}>No photo yet. Add your own, or it stands on your shelf as a drawing until it’s in the catalogue.</Text>
      ) : null}

      {/* One chip with the category, guessed from the name; tap it for the full row (D51, D55). */}
      <Controller
        control={control}
        name="category"
        render={({ field }) =>
          catOpen ? (
            <View style={styles.bleed}>
              <Chips
                options={CATEGORIES.map((c) => ({ value: c, label: categoryLabel[c], icon: CATEGORY_ICON[c] }))}
                value={field.value}
                onChange={(c) => {
                  field.onChange(c);
                  setCatTouched(true);
                  catPicked.current = true;
                  setCatOpen(false);
                }}
                accessibilityLabel="Category"
                scroll
              />
            </View>
          ) : (
            <View style={styles.catRow}>
              <Pressable
                onPress={() => setCatOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Category: ${categoryLabel[field.value]}. Change`}
                style={({ pressed }) => [styles.catChip, pressed && styles.pressed]}
              >
                <Icon name={CATEGORY_ICON[field.value]} size={18} />
                <Text style={styles.catLabel}>{categoryLabel[field.value]}</Text>
                <Icon name="chevronDown" size={14} strokeWidth={2.4} />
              </Pressable>
              {!catTouched && guessCategory(name ?? '') === field.value ? <Text style={[styles.small, styles.flex]}>Guessed from the name</Text> : null}
            </View>
          )
        }
      />


      {/* Shade, size, link and note only appear when asked for (D55); shade and size are two fields (D76). */}
      {shadeShown ? (
        <>
          <Controller
            control={control}
            name="shade"
            render={({ field, fieldState }) => (
              <TextField
                label="Shade"
                autoCorrect={false}
                placeholder="Ruby Woo, 120, Light"
                value={field.value ?? ''}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={fieldState.error?.message}
                maxLength={120}
                autoFocus={asked === 'shade'}
              />
            )}
          />
          {variants.length > 1 ? (
            <Field label="Or pick one from the shop’s page">
              <Chips
                options={variants.map((v) => ({ value: v, label: v }))}
                value={pageChoice}
                onChange={(v) => {
                  // A page's option can be a shade, a size or both ("Light 30 ml"): fill each field.
                  const picked = splitVariant(v);
                  setPageChoice(v);
                  setValue('shade', picked.shade ?? '', { shouldDirty: true });
                  setValue('size', picked.size ?? '', { shouldDirty: true });
                  if (picked.size) setShown((x) => ({ ...x, size: true }));
                }}
                accessibilityLabel="Shades and sizes on the page"
              />
            </Field>
          ) : null}
        </>
      ) : null}
      {shown.size ? (
        <Controller
          control={control}
          name="size"
          render={({ field, fieldState }) => (
            <TextField
              label="Size"
              autoCorrect={false}
              placeholder="50 ml, 30 g"
              value={field.value ?? ''}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
              maxLength={60}
              autoFocus={asked === 'size'}
            />
          )}
        />
      ) : null}
      {shown.link && !fromLink ? (
        <TextField
          label="Link"
          hint="It shows under Where to buy."
          leading={<Icon name="link" size={16} color={colors.inkMuted} />}
          value={link}
          onChangeText={(v) => {
            setLink(v);
            setExtraErrors((e) => (e.link ? { ...e, link: undefined } : e));
          }}
          error={extraErrors.link}
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={2000}
          autoFocus
        />
      ) : null}
      {shown.note ? (
        <Controller
          control={control}
          name="notes"
          render={({ field, fieldState }) => (
            <TextField
              label="Note"
              placeholder="Where you got it, what you think so far"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
              multiline
              maxLength={5000}
              autoFocus
            />
          )}
        />
      ) : null}
      {!shadeShown || !shown.size || (!shown.link && !fromLink) || !shown.note ? (
        <View style={styles.more}>
          {shadeShown ? null : <AddChip label="Shade" onPress={() => open('shade')} />}
          {shown.size ? null : <AddChip label="Size" onPress={() => open('size')} />}
          {shown.link || fromLink ? null : <AddChip label="Link" onPress={() => open('link')} />}
          {shown.note ? null : <AddChip label="Note" onPress={() => open('note')} />}
        </View>
      ) : null}

      {/* Where it goes, just above the button: Empties · Have · Want, Have unless changed (D82). */}
      <Controller control={control} name="status" render={({ field }) => <StatusChoice value={field.value} onChange={field.onChange} />} />
      {/* Yours: each question is one line with its answer; tap a line to change it (D55). */}
      {status === 'owned' ? (
        <View>
          <View style={styles.card}>
            <ExpiryRow
              label="Opened"
              value={extras.opened === 'no' || !openedOn ? 'Not yet' : whenLabel(openedOn)}
              open={openRow === 'opened'}
              onPress={() => toggle('opened')}
            >
              {/* "About when?" stops, or an exact date (D67). */}
              <View style={styles.lines}>
                <WhenPicker
                  question="About when did you open it?"
                  value={extras.opened === 'no' ? null : openedOn}
                  onChange={(iso) => put({ opened: 'date', openedOn: iso })}
                />
                {extras.opened === 'no' ? null : <TextAction label="Not opened yet" onPress={() => put({ opened: 'no' })} />}
              </View>
            </ExpiryRow>
            <ExpiryRow
              label="After opening"
              value={lasts ? monthsLabel(lasts) : 'Add'}
              // The opened date alone gives no reminder; this is what's missing.
              sub={openedOn && !bestBefore && asksForDate(category) ? 'Get a reminder before it expires' : undefined}
              jar={lasts}
              open={openRow === 'lasts'}
              onPress={() => toggle('lasts')}
            >
              <LastsPicker value={lasts} onChange={(m) => put({ lastsMonths: m })} usual={null} />
            </ExpiryRow>
            <ExpiryRow
              label="Date on the pack"
              value={extras.packOn ? packLabel(extras.packOn) : 'Add'}
              open={openRow === 'pack'}
              onPress={() => toggle('pack')}
            >
              <PackPicker value={extras.packOn} onChange={(iso) => put({ packOn: iso })} />
            </ExpiryRow>
            <View style={[styles.switchRow, shelfFull && styles.disabled]}>
              <View style={styles.flex}>
                <Text style={styles.rowLabel}>Add to your routine</Text>
                <Text style={styles.small}>{shelfFull ? `Your routine is full (${SHELF_CAPACITY}). Remove one on My shelf first.` : shelvesRead ? `On My shelf · ${onShelf} of ${SHELF_CAPACITY} places taken` : 'Shown on My shelf'}</Text>
              </View>
              {/* The same switch as "Where is it?" (D42). */}
              <Switch
                value={toShelf && !shelfFull}
                onValueChange={setToShelf}
                disabled={shelfFull}
                accessibilityLabel="Add to your routine"
                trackColor={{ false: colors.ledge, true: colors.ink }}
                thumbColor={colors.ground}
                ios_backgroundColor={colors.ledge}
                style={{ alignSelf: 'center' }}
              />
            </View>
          </View>
          {bestBefore ? <Text style={[styles.small, styles.under]}>{`Best before ${dateLabel(bestBefore)}`}</Text> : null}
        </View>
      ) : null}

      {status === 'finished' ? (
        <View style={styles.card}>
          <ExpiryRow
            label="Used up"
            value={usedOn ? whenLabel(usedOn) : 'Today'}
            open={openRow === 'used'}
            onPress={() => toggle('used')}
          >
            <WhenPicker question="About when did you use it up?" value={usedOn} onChange={(iso) => put({ usedUp: 'date', finishedOn: iso })} />
          </ExpiryRow>
          <ExpiryRow
            label="Buy again?"
            value={extras.again ? repurchaseLabel[extras.again] : 'Add'}
            sub={extras.again === 'yes' || extras.again === 'unsure' ? 'It goes in Want too' : undefined}
            open={openRow === 'again'}
            onPress={() => toggle('again')}
          >
            <Chips
              options={REPURCHASE_INTENTS.map((r) => ({ value: r, label: repurchaseLabel[r] }))}
              value={extras.again}
              onChange={(r) => put({ again: r })}
              onClear={() => put({ again: null })}
              accessibilityLabel="Would you buy it again?"
            />
          </ExpiryRow>
          <ExpiryRow
            label="Your rating"
            value={extras.rating ? `${extras.rating} of 5` : 'Add'}
            sub={extras.rating ? 'Only you see it' : undefined}
            open={openRow === 'rating'}
            onPress={() => toggle('rating')}
            last
          >
            <RatingInput value={extras.rating} onChange={(r) => put({ rating: r })} />
          </ExpiryRow>
        </View>
      ) : null}

      {add.isError ? <Notice>{toAppError(add.error).message}</Notice> : null}
      {addFromForm.isError ? <Notice>{toAppError(addFromForm.error).message}</Notice> : null}
      {pickFailed ? <Notice>We couldn’t open that product. Check your connection and try again.</Notice> : null}
      {canSharePhoto ? (
        <View style={styles.sharePhoto}>
          <View style={styles.flex}>
            <Text style={styles.shareTitle}>Use my photo too</Text>
            <Text style={styles.small}>If it’s clear, we may cut it out and show it with this product for everyone.</Text>
          </View>
          <Switch
            value={sharePhoto}
            onValueChange={setSharePhoto}
            accessibilityLabel="Use my photo too"
            accessibilityHint="If it’s clear, we may cut it out and show it with this product for everyone."
            trackColor={{ false: colors.ledge, true: colors.ink }}
            thumbColor={colors.ground}
            ios_backgroundColor={colors.ledge}
            style={{ alignSelf: 'center' }}
          />
        </View>
      ) : null}
      <Button
        label={`Add to ${ownershipLabel[status ?? 'owned']}`}
        onPress={() => void onSubmit()}
        loading={busy || checking || loadingOnline}
      />
      <Text style={[styles.small, styles.center]}>It goes in the catalogue too. Once we’ve checked it, others can find it. {status === 'finished' ? 'Your notes and rating stay private.' : 'Your notes stay private.'}</Text>
      <ShadeSheet
        key={shadeFor?.id ?? 'none'}
        product={shadeFor}
        where={ownershipLabel[status ?? 'owned']}
        onClose={() => setShadeFor(null)}
        onPick={addVariantFromForm}
        onOther={(text) => {
          if (!shadeFor) return;
          // A product that only comes in sizes gets the text as a size.
          const sizes = shadeFor.variants.filter((x) => !x.isDefault).every((x) => !x.shadeName && x.sizeLabel);
          addAsNewShade(shadeFor, sizes ? null : text, sizes ? text : null);
        }}
      />
      <WhichOneSheet
        which={which}
        onClosing={() => {
          nameTurn.current += 1;
        }}
        onClose={() => setWhich(null)}
        onPickClose={pickClose}
        onPickName={(n) => void pickName(n)}
        onKeep={() => {
          const typed = getValues('name') ?? '';
          answered.current = keyOf(formQuery());
          void onSubmit(true, { shortName: isShortName(typed) });
        }}
      />
      <ExistingSheet
        existing={existing}
        onClose={() => setExisting(null)}
        onOpen={openMine}
        onAddCatalogue={(productId) => void pickCatalogue(productId)}
        onAddMine={() => {
          if (existing?.kind === 'library' && !existing.loose) wantsAnother.current = true;
          answered.current = keyOf(formQuery());
          if (submitAfter.current) void onSubmit(true);
        }}
      />
    </Screen>
  );
}

/** A brand and name as one key, however they're spaced or capitalised. */
const keyOf = (q: BrandAndName) => `${normalize(q.brand)}|${normalize(q.name)}`;

/** "Today" → "today", "About 1 month ago" → "about…"; a date ("3 Nov 2026") stays as it is. */
const lowerStart = (t: string) => (/^(Today|Yesterday|About)\b/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);

type Row = 'opened' | 'lasts' | 'pack' | 'used' | 'again' | 'rating';

/** "+ Link": an optional field that isn't on the page until it's wanted (D55). */
function AddChip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Add ${label.toLowerCase()}`}
      style={({ pressed }) => [styles.addChip, pressed && styles.pressed]}
    >
      <Icon name="plus" size={14} strokeWidth={2.4} />
      <Text style={styles.addChipLabel}>{label}</Text>
    </Pressable>
  );
}

/** A labelled choice, labelled like a text field so the form reads as one list. */
function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <View>
        <AppText variant="label">{label}</AppText>
        {hint ? <AppText variant="bodySoft">{hint}</AppText> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // With the box's own padding, as tall as Brand.
  nameInput: { minHeight: 40 },
  field: { gap: space.sm },
  product: { flexDirection: 'row', alignItems: 'flex-start', gap: space.lg },
  readRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  names: { flex: 1, minWidth: 0, gap: space.xs },
  // Lets the chips scroll to the screen's edge.
  bleed: { marginRight: -space.xl },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  catChip: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm - 2,
    paddingLeft: space.md,
    paddingRight: space.md + 2,
    borderRadius: radius.full,
    backgroundColor: colors.chip,
  },
  catLabel: { ...text.strong, color: colors.ink },
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, paddingHorizontal: space.lg },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingVertical: space.sm },
  rowLabel: { ...text.body, color: colors.ink },
  under: { marginTop: space.sm },
  more: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  addChip: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.ledge,
  },
  addChipLabel: { ...text.strong, color: colors.ink },
  sharePhoto: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: space.lg, borderTopWidth: 1, borderColor: colors.rule },
  found: { gap: space.sm, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.wash },
  foundHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 },
  kicker: { ...text.kicker, color: colors.inkSoft },
  foundRow: { flexDirection: 'row', gap: space.sm },
  standing: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', paddingHorizontal: space.sm, paddingBottom: space.md },
  standingItem: { alignItems: 'center' },
  standingWait: { opacity: 0.55 },
  standingNote: { ...text.caption, color: colors.inkSoft, position: 'absolute', top: space.sm, left: 0, right: 0, textAlign: 'center' },
  standChoice: { gap: space.sm },
  // As tall as the two cards (StandChoice, small).
  standWait: { height: 134, alignItems: 'center', justifyContent: 'center' },
  // The tiles, their shop names and two lines of words: the same height looking, found or not found.
  foundEmpty: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 92 + 4 + 18 + space.sm + 36 },
  foundSays: { minHeight: 36 },
  // Four fit side by side; on the narrowest phones they get a little narrower instead of running off the card.
  foundCell: { width: 76, flexShrink: 1, gap: 4, alignItems: 'center' },
  foundTile: {
    width: '100%',
    height: 92,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.ground,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  foundTileOn: { borderWidth: 2.5, borderColor: colors.ink },
  foundImage: { width: '90%', height: '90%' },
  foundHost: { ...text.caption, color: colors.inkSoft, maxWidth: '100%', textAlign: 'center' },
  foundMore: { backgroundColor: colors.wash, gap: 2 },
  foundMoreLine: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  findRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    padding: space.md + 2,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.rule,
  },
  center: { textAlign: 'center' },
  shareTitle: { ...text.strong, color: colors.ink },
  disabled: { opacity: 0.4 },
  flex: { flex: 1 },
  lines: { gap: space.md },
  source: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: touchTarget,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    backgroundColor: colors.wash,
  },
  sourceLabel: { ...text.caption, color: colors.ink },
  small: { ...text.caption, color: colors.inkSoft },
  pressed: { opacity: 0.55 },
});
