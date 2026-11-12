import { zodResolver } from '@hookform/resolvers/zod';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text } from 'react-native';
import { Controller, useForm, useWatch } from 'react-hook-form';

import { Icon } from '@/components/icons';

import { PhotoField } from '@/components/photo-field';
import { Bottle } from '@/components/shelf';
import { AppText, Button, Chips, Notice, Screen, Section, TextField, TopBar } from '@/components/ui';
import { useAddManually } from '@/data/mutations';
import { CATEGORIES, categoryLabel, OWNERSHIP_STATUSES, ownershipLabel, type ProductCategory } from '@/domain/library';
import { personalProductSchema, type PersonalProductForm, type PersonalProductInput } from '@/domain/validation';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { photoFromUrl } from '@/lib/photo-picker';
import { colors, fonts, space } from '@/theme/tokens';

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
  photo?: string;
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
  const [shopPhoto, setShopPhoto] = useState<'loading' | 'shown' | 'failed' | null>(params.photo ? 'loading' : null);
  const variants = parseList(params.variants);
  const missing = new Set((params.missing ?? '').split(',').filter(Boolean));
  const startCategory = (CATEGORIES as readonly string[]).includes(params.category ?? '') ? (params.category as ProductCategory) : null;

  // The shop's photo becomes a local JPEG, so it uploads to the private folder like any other.
  useEffect(() => {
    if (!params.photo) return;
    let live = true;
    photoFromUrl(params.photo)
      .then((p) => {
        if (!live) return;
        setPhoto((current) => current ?? p.uri);
        setShopPhoto('shown');
      })
      .catch(() => live && setShopPhoto('failed'));
    return () => {
      live = false;
    };
  }, [params.photo]);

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
        imageFromShop: shopPhoto === 'shown',
      },
      { onSuccess: (id) => router.replace({ pathname: '/item/[id]', params: { id, added: '1' } }) },
    ),
  );

  return (
    <Screen bottomInset>
      <TopBar onBack={() => goBack('/search')} title={fromLink ? 'New product' : 'Add it manually'} />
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
            <Notice>{`This shop only shared part of the details. Fill in the rest${missing.has('photo') ? ', and add a photo if you like' : ''}.`}</Notice>
          ) : (
            <AppText variant="bodySoft">Check the details, then add it. Only you can see it.</AppText>
          )}
        </>
      ) : (
        <AppText variant="bodySoft">For anything that isn’t in the catalogue. Only you can see it.</AppText>
      )}

      <PhotoField
        uri={photo}
        onChange={(uri) => {
          setPhoto(uri);
          setShopPhoto(null);
        }}
        busy={add.isPending && Boolean(photo)}
        placeholder={<Bottle uri={null} category={category} name={name || 'Product'} scale={1.6} />}
      />
      {shopPhoto === 'shown' ? <Text style={styles.small}>Photo from the shop. Only you see it.</Text> : null}
      {shopPhoto === 'loading' ? <Text style={styles.small}>Getting the shop’s photo…</Text> : null}
      {shopPhoto === 'failed' ? <Text style={styles.small}>The shop’s photo didn’t load. Add your own if you like.</Text> : null}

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
            <Section label={`On the page · ${variants.length}`}>
              <Chips
                options={variants.map((v) => ({ value: v, label: v }))}
                value={variants.includes(field.value ?? '') ? field.value : null}
                onChange={field.onChange}
                accessibilityLabel="Shades or sizes on the page"
              />
            </Section>
          )}
        />
      ) : null}

      <Controller
        control={control}
        name="category"
        render={({ field }) => (
          <Section label="Category">
            <Chips
              options={CATEGORIES.map((c) => ({ value: c, label: categoryLabel[c] }))}
              value={field.value}
              onChange={field.onChange}
              accessibilityLabel="Category"
            />
          </Section>
        )}
      />

      <Controller
        control={control}
        name="status"
        render={({ field }) => (
          <Section label="Add to">
            <Chips
              options={OWNERSHIP_STATUSES.map((s) => ({ value: s, label: ownershipLabel[s] }))}
              value={field.value}
              onChange={field.onChange}
              accessibilityLabel="Add to"
            />
          </Section>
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
      <Button label="Add to library" onPress={onSubmit} loading={add.isPending} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  source: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: space.md, borderRadius: 16, backgroundColor: '#F6F6F4' },
  sourceLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: '#626262', marginTop: -space.sm },
  pressed: { opacity: 0.5 },
});
