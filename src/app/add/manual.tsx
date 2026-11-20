import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { Icon } from '@/components/icons';

import { PhotoField } from '@/components/photo-field';
import { Bottle } from '@/components/shelf';
import { AppText, Button, Chips, Notice, Screen, Segmented, TextField, TopBar } from '@/components/ui';
import { useAddManually } from '@/data/mutations';
import { CATEGORIES, categoryLabel, OWNERSHIP_STATUSES, ownershipLabel, type ProductCategory } from '@/domain/library';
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
  const [category, name] = useWatch({ control, name: ['category', 'name'] });

  const onSubmit = handleSubmit((values) =>
    add.mutate(
      {
        ...values,
        photoUri: photo,
        sourceUrl: fromLink && params.source ? params.source : null,
      },
      {
        onSuccess: async (id) => {
          if (fromLink && suggest) {
            setSaving(true);
            await suggestFromLink(requireSupabase(), id, { pageImages: parseList(params.images).slice(0, 6), barcode: params.barcode ?? null });
            setSaving(false);
          }
          router.replace({ pathname: '/item/[id]', params: { id, added: '1' } });
        },
      },
    ),
  );

  return (
    <Screen bottomInset>
      <TopBar onBack={() => goBack('/search')} title={fromLink ? 'New product' : 'Add it yourself'} />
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

      <PhotoField
        uri={photo}
        onChange={setPhoto}
        busy={add.isPending && Boolean(photo)}
        placeholder={<Bottle uri={null} category={category} name={name || 'Product'} scale={1.6} />}
      />
      {fromLink && !photo ? (
        <View style={styles.soon}>
          <Text style={styles.soonTitle}>Photo coming soon</Text>
          <Text style={styles.small}>We don’t use shop photos. Until it’s in the catalogue, it stands on your shelf as a drawing. You can add your own photo above.</Text>
        </View>
      ) : null}

      <Controller
        control={control}
        name="brand"
        render={({ field, fieldState }) => (
          <TextField
            label="Brand"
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

      <Controller
        control={control}
        name="category"
        render={({ field }) => (
          <Field label="Category">
            <Chips
              options={CATEGORIES.map((c) => ({ value: c, label: categoryLabel[c] }))}
              value={field.value}
              onChange={field.onChange}
              accessibilityLabel="Category"
            />
          </Field>
        )}
      />

      <Controller
        control={control}
        name="status"
        render={({ field }) => (
          // The same Used up · Have · Want switch as the product page (design system).
          <Field label="Add to">
            <Segmented
              options={OWNERSHIP_STATUSES.map((s) => ({ value: s, label: ownershipLabel[s] }))}
              value={field.value}
              onChange={field.onChange}
              accessibilityLabel="Add to"
            />
          </Field>
        )}
      />

      <Controller
        control={control}
        name="notes"
        render={({ field, fieldState }) => (
          <TextField
            label="Note (optional)"
            placeholder="Where you got it, what you think so far"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            multiline
            maxLength={5000}
          />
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

/** A labelled choice, labelled like a text field so the form reads as one list. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <AppText variant="label">{label}</AppText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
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
