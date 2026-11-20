import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { CATEGORY_ICON, Icon } from '@/components/icons';

import { ExpiryRow, LastsPicker, monthsLabel, PackPicker, packLabel, startingPackDate } from '@/components/expiry';
import { PhotoField } from '@/components/photo-field';
import { RatingInput } from '@/components/rating';
import { Bottle } from '@/components/shelf';
import { AppText, Button, Chips, Notice, Screen, Segmented, TextAction, TextField, TopBar } from '@/components/ui';
import { SHELF_CAPACITY } from '@/data/collections';
import { useAddManually } from '@/data/mutations';
import { useShelf } from '@/data/queries';
import { extrasPatch, NO_EXTRAS, productLinkSchema, type AddExtras } from '@/domain/add-extras';
import { usualLasts } from '@/domain/expiry';
import {
  CATEGORIES,
  categoryLabel,
  dateLabel,
  expiresOn,
  OWNERSHIP_STATUSES,
  ownershipLabel,
  REPURCHASE_INTENTS,
  repurchaseLabel,
  todayISO,
  type ProductCategory,
} from '@/domain/library';
import { personalProductSchema, type PersonalProductForm, type PersonalProductInput } from '@/domain/validation';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { suggestFromLink } from '@/data/submissions';
import { requireSupabase } from '@/lib/supabase';
import { colors, radius, space, stone, text, touchTarget } from '@/theme/tokens';

type Params = {
  name?: string;
  /** Set by Add from a link (app/add/link.tsx), with what the shop's page gave. */
  from?: 'link';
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
  const [photo, setPhoto] = useState<string | null>(null);
  // From a link the shop's photo is never used (D38): a drawing stands in until the
  // catalogue has its own photo. Suggesting it for the catalogue is on by default.
  const [suggest, setSuggest] = useState(fromLink);
  const [saving, setSaving] = useState(false);
  // The "Yours" answers and the link live outside the form's schema: they're optional extras (D49).
  // As on the wireframe: opened today, lasting 12 months, until you say otherwise.
  const [extras, setExtras] = useState<AddExtras>({ ...NO_EXTRAS, opened: 'today' });
  // Which expiry row is open under "When does it expire?" (D50).
  const [expiryOpen, setExpiryOpen] = useState<'lasts' | 'pack' | null>(null);
  const [extraErrors, setExtraErrors] = useState<{ openedOn?: string; finishedOn?: string; link?: string }>({});
  const [link, setLink] = useState('');
  const routine = useShelf().shelf;
  const onShelf = routine?.items.filter((i) => i.libraryItemId).length ?? 0;
  const shelfFull = onShelf >= SHELF_CAPACITY;
  const [toShelf, setToShelf] = useState(true);
  const put = (patch: Partial<AddExtras>) => setExtras((x) => ({ ...x, ...patch }));
  const variants = parseList(params.variants);
  const missing = new Set((params.missing ?? '').split(',').filter(Boolean));
  const startCategory = (CATEGORIES as readonly string[]).includes(params.category ?? '') ? (params.category as ProductCategory) : null;

  const { control, handleSubmit } = useForm<PersonalProductForm, unknown, PersonalProductInput>({
    resolver: zodResolver(personalProductSchema),
    defaultValues: {
      brand: params.brand ?? '',
      name: params.name ?? '',
      variantLabel: params.variant ?? '',
      category: startCategory ?? 'makeup',
      status: 'owned',
      notes: '',
    },
  });
  const [category, name, status] = useWatch({ control, name: ['category', 'name', 'status'] });

  const onSubmit = handleSubmit((values) => {
    const { patch, errors } = extrasPatch(values.status, { ...extras, lastsMonths: lasts });
    const typedLink = fromLink ? { success: true as const, data: params.source ?? null } : productLinkSchema.safeParse(link);
    const linkError = typedLink.success ? undefined : typedLink.error.issues[0]?.message;
    setExtraErrors({ ...errors, link: linkError });
    if (errors.openedOn || errors.finishedOn || linkError) return;
    add.mutate(
      {
        ...values,
        photoUri: photo,
        sourceUrl: typedLink.success ? typedLink.data : null,
        patch,
        routine:
          values.status === 'owned' && toShelf && !shelfFull
            ? {
                shelf: routine ? { id: routine.id, version: routine.version } : null,
                placements: (routine?.items ?? []).flatMap((i) => (i.libraryItemId ? [{ libraryItemId: i.libraryItemId, note: i.note }] : [])),
                name: routine?.name ?? 'My shelf',
              }
            : undefined,
      },
      {
        onSuccess: async ({ id, partial }) => {
          if (fromLink && suggest) {
            setSaving(true);
            await suggestFromLink(requireSupabase(), id, { pageImages: parseList(params.images).slice(0, 6), barcode: params.barcode ?? null });
            setSaving(false);
          }
          router.replace({ pathname: '/item/[id]', params: { id, added: '1', ...(partial ? { partial: '1' } : {}) } });
        },
      },
    );
  });
  // Until you pick one, After opening starts on what packs like this usually say (D50).
  const usual = usualLasts(category, name ?? '');
  const lasts = extras.lastsMonths ?? usual?.months ?? null;
  const openedOn = extras.opened === 'today' ? todayISO() : extras.opened === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(extras.openedOn) ? extras.openedOn : null;
  const bestBefore = expiresOn(openedOn, lasts, extras.packOn);

  return (
    <Screen bottomInset>
      <TopBar onBack={() => goBack('/search')} title={fromLink ? 'New product' : 'Add it yourself'} titleAlign="left" />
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
          ) : (
            <AppText variant="bodySoft">Check the details, then add it. Only you can see it.</AppText>
          )}
        </>
      ) : (
        <AppText variant="bodySoft">For anything that isn’t in the catalogue. Only you can see it.</AppText>
      )}

      <Text style={styles.part} accessibilityRole="header">
        The product
      </Text>
      <PhotoField
        uri={photo}
        onChange={setPhoto}
        busy={add.isPending && Boolean(photo)}
        framed
        placeholder={<Bottle uri={null} category={category} name={name || 'Product'} scale={1.6} />}
      />
      {fromLink && !photo ? (
        <View style={styles.soon}>
          <Text style={styles.soonTitle}>Photo coming soon</Text>
          <Text style={styles.small}>We don’t use shop photos. Until it’s in the catalogue, it stands on your shelf as a drawing. You can add your own photo above.</Text>
        </View>
      ) : null}

      {/* Grouped fields with a title; labels sit inside the fields as placeholders (D52). */}
      <Group title="Details">
      <Controller
        control={control}
        name="brand"
        render={({ field, fieldState }) => (
          <TextField
            label="Brand"
            hideLabel
            placeholder="Brand"
            hint={missing.has('brand') && !field.value ? 'We couldn’t read the brand.' : undefined}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="words"
            maxLength={120}
            returnKeyType="next"
          />
        )}
      />
      <Controller
        control={control}
        name="name"
        render={({ field, fieldState }) => (
          <TextField
            label="Product name"
            hideLabel
            placeholder="Product name"
            hint={missing.has('name') && !field.value ? 'We couldn’t read the name.' : undefined}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            autoCapitalize="sentences"
            maxLength={200}
            returnKeyType="next"
          />
        )}
      />
      <Controller
        control={control}
        name="variantLabel"
        render={({ field, fieldState }) => (
          <TextField
            label="Shade or size (optional)"
            hideLabel
            placeholder="Shade or size (optional)"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            maxLength={120}
          />
        )}
      />
      {variants.length > 1 ? (
        <Controller
          control={control}
          name="variantLabel"
          render={({ field }) => (
            <Field label={`On the page · ${variants.length}`}>
              <Chips
                options={variants.map((v) => ({ value: v, label: v }))}
                value={variants.includes(field.value ?? '') ? field.value : null}
                onChange={field.onChange}
                accessibilityLabel="Shades or sizes on the page"
              />
            </Field>
          )}
        />
      ) : null}

      </Group>

      <Controller
        control={control}
        name="category"
        render={({ field }) => (
          <Group title="Category">
            {/* One row of icon chips that scrolls sideways (D51, canvas Cat6Scroll). */}
            <View style={styles.bleed}>
              <Chips
                options={CATEGORIES.map((c) => ({ value: c, label: categoryLabel[c], icon: CATEGORY_ICON[c] }))}
                value={field.value}
                onChange={field.onChange}
                accessibilityLabel="Category"
                scroll
              />
            </View>
          </Group>
        )}
      />

      {fromLink ? null : (
        <Group title="Where you found it">
          <TextField
            label="Link (optional)"
            hideLabel
            placeholder="Paste a link (optional)"
            hint="It shows under Where to buy."
            leading={<Icon name="link" size={16} color={colors.inkMuted} />}
            value={link}
            onChangeText={setLink}
            error={extraErrors.link}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={2000}
          />
        </Group>
      )}

      <View style={styles.yours}>
        <Text style={styles.part} accessibilityRole="header">
          Yours
        </Text>
        <AppText variant="bodySoft">Only you see this</AppText>
      </View>

      <Controller
        control={control}
        name="status"
        render={({ field }) => (
          // The same Used up · Have · Want switch as the product page (design system).
          <Group title="Add to">
            <Segmented
              options={OWNERSHIP_STATUSES.map((s) => ({ value: s, label: ownershipLabel[s] }))}
              value={field.value}
              onChange={field.onChange}
              accessibilityLabel="Add to"
            />

          </Group>
        )}
      />

      {status === 'owned' ? (
        <>
          <Field label="Opened?" hint="We’ll remind you before it’s past its best.">
            <Chips
              options={[
                { value: 'no', label: 'Not yet' },
                { value: 'today', label: 'Today' },
                { value: 'date', label: 'Pick a date' },
              ]}
              value={extras.opened}
              onChange={(v) => put({ opened: v as AddExtras['opened'] })}
              accessibilityLabel="Opened?"
            />
          </Field>
          {extras.opened === 'date' ? (
            <TextField
              label="Opened on"
              hideLabel
              placeholder="Opened on (YYYY-MM-DD)"
              value={extras.openedOn}
              onChangeText={(v) => put({ openedOn: v })}
              error={extraErrors.openedOn}
              keyboardType="numbers-and-punctuation"
              autoCorrect={false}
              maxLength={10}
            />
          ) : null}
          <View>
            <AppText variant="label">Expiry</AppText>
            <View style={styles.expiry}>
              <ExpiryRow
                label="After opening"
                value={lasts ? monthsLabel(lasts) : 'Add'}
                jar={lasts}
                sub={lasts ? (extras.lastsMonths === null && usual ? `Usual for ${usual.kind}` : 'From the pack') : undefined}
                open={expiryOpen === 'lasts'}
                onPress={() => setExpiryOpen((o) => (o === 'lasts' ? null : 'lasts'))}
              >
                <LastsPicker value={lasts ?? 12} onChange={(m) => put({ lastsMonths: m })} usual={usual} />
              </ExpiryRow>
              <ExpiryRow
                label="Date on the pack"
                value={extras.packOn ? packLabel(extras.packOn) : 'Add'}
                open={expiryOpen === 'pack'}
                onPress={() => {
                  if (!extras.packOn) put({ packOn: startingPackDate() });
                  setExpiryOpen((o) => (o === 'pack' ? null : 'pack'));
                }}
                last
              >
                <PackPicker value={extras.packOn ?? startingPackDate()} onChange={(iso) => put({ packOn: iso })} />
              </ExpiryRow>
            </View>
            {bestBefore ? <AppText variant="bodySoft">{`Best before ${dateLabel(bestBefore)}`}</AppText> : null}
          </View>
          <View style={[styles.suggest, styles.center, shelfFull && styles.disabled]}>
            <View style={[styles.flex, styles.lines]}>
              <Text style={styles.soonTitle}>Put it on my routine shelf</Text>
              <Text style={styles.small}>
                {shelfFull ? `Your shelf holds ${SHELF_CAPACITY}. Replace one from Home to add this.` : `It stands next to what you use now · ${onShelf} of ${SHELF_CAPACITY}`}
              </Text>
            </View>
            {/* The same switch as "Where is it?" (D42). */}
            <Switch
              value={toShelf && !shelfFull}
              onValueChange={setToShelf}
              disabled={shelfFull}
              accessibilityLabel="Put it on my routine shelf"
              trackColor={{ false: colors.ledge, true: colors.ink }}
              thumbColor={colors.ground}
              ios_backgroundColor={colors.ledge}
            />
          </View>
        </>
      ) : null}

      {status === 'finished' ? (
        <>
          <Field label="Used it up">
            <Chips
              options={[
                { value: 'today', label: 'Today' },
                { value: 'week', label: 'Last week' },
                { value: 'date', label: 'Pick a date' },
              ]}
              value={extras.usedUp}
              onChange={(v) => put({ usedUp: v as AddExtras['usedUp'] })}
              accessibilityLabel="Used it up"
            />
          </Field>
          {extras.usedUp === 'date' ? (
            <TextField
              label="Used up on"
              hideLabel
              placeholder="Used up on (YYYY-MM-DD)"
              value={extras.finishedOn}
              onChangeText={(v) => put({ finishedOn: v })}
              error={extraErrors.finishedOn}
              keyboardType="numbers-and-punctuation"
              autoCorrect={false}
              maxLength={10}
              trailing={<TextAction label="Today" onPress={() => put({ finishedOn: todayISO() })} />}
            />
          ) : null}
          <Field label="Would you buy it again?" hint="Yes or Maybe puts it on your list.">
            <Chips
              options={REPURCHASE_INTENTS.map((r) => ({ value: r, label: r === 'unsure' ? 'Maybe' : repurchaseLabel[r] }))}
              value={extras.again}
              onChange={(r) => put({ again: r })}
              onClear={() => put({ again: null })}
              accessibilityLabel="Would you buy it again?"
            />
          </Field>
          <Field label="Your rating" hint="Only you see it">
            <RatingInput value={extras.rating} onChange={(r) => put({ rating: r })} />
          </Field>
        </>
      ) : null}

      {status === 'wishlist' ? <AppText variant="bodySoft">It goes on your list. When you buy it, switch it to Have on its page.</AppText> : null}

      <Controller
        control={control}
        name="notes"
        render={({ field, fieldState }) => (
          <Group title="Note">
            <TextField
              label="Note (optional)"
              hideLabel
              placeholder="Where you got it, what you think so far (optional)"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
              multiline
              maxLength={5000}
            />
          </Group>
        )}
      />

      {add.isError ? <Notice>{toAppError(add.error).message}</Notice> : null}
      {fromLink ? (
        <Pressable
          onPress={() => setSuggest((v) => !v)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: suggest }}
          style={({ pressed }) => [styles.suggest, pressed && styles.pressed]}
        >
          <View style={[styles.check, suggest && styles.checkOn]}>{suggest ? <Icon name="check" size={14} color={colors.ground} strokeWidth={3} /> : null}</View>
          <View style={[styles.flex, styles.lines]}>
            <Text style={styles.soonTitle}>Suggest it for the catalogue</Text>
            <Text style={styles.small}>So others can find it and rate it. We send the brand, name, size and the link — never your notes.</Text>
          </View>
        </Pressable>
      ) : null}
      <Button label="Add to library" onPress={onSubmit} loading={add.isPending || saving} />
    </Screen>
  );
}

/** A titled group of fields; the fields inside use placeholders instead of labels (D52). */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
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
  field: { gap: space.sm },
  group: { gap: space.sm },
  groupTitle: { ...text.section, color: colors.ink },
  // Lets the chips scroll to the screen's edge.
  bleed: { marginRight: -space.xl },
  expiry: { marginTop: space.sm, borderTopWidth: 1, borderColor: colors.rule },
  // "The product" and "Yours": the two parts of the form, like the product page's tabs.
  part: { ...text.subheading, color: colors.ink },
  yours: { gap: space.xs, paddingTop: space.xl, borderTopWidth: 1, borderColor: colors.rule },
  center: { alignItems: 'center' },
  disabled: { opacity: 0.4 },
  flex: { flex: 1 },
  lines: { gap: space.xs },
  // Hugs the photo above it: closer than the screen's section gap.
  soon: { gap: space.xs, marginTop: -space.sm },
  soonTitle: { ...text.strong, color: colors.ink },
  suggest: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  check: { width: 24, height: 24, borderRadius: radius.sm, borderWidth: 1.5, borderColor: stone[500], alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.ink, borderColor: colors.ink },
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
