import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { CatalogProduct, CatalogVariant } from '@/data/catalog';
import { colors, fonts, radius, space, text } from '@/theme/tokens';
import { Sheet } from './sheet';
import { Button, TextAction, TextField } from './ui';
import { Text } from './text';

const nameOf = (v: CatalogVariant) => v.label || [v.shadeName, v.sizeLabel].filter(Boolean).join(' · ') || 'Standard';

/**
 * "Which shade?" (D83, canvas B3): a catalogue product picked in "Which one is it?" that comes in
 * several shades or sizes, when none was typed. One question, then it's added. Beauty Shelf won't
 * know every shade: "Mine isn't listed" adds the one typed as a new shade of the product, and
 * "I'm not sure" adds it without one.
 */
export function ShadeSheet({
  product,
  where,
  onClose,
  onPick,
  onOther,
}: {
  product: CatalogProduct | null;
  /** "Have" */
  where: string;
  onClose: () => void;
  onPick: (variant: CatalogVariant) => void;
  /** A shade or size that isn't listed (text), or none at all (null). */
  onOther: (shade: string | null) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [other, setOther] = useState<string | null>(null);
  const variants = product?.variants.filter((v) => !v.isDefault) ?? [];
  const fallback = product?.variants.find((v) => v.isDefault) ?? null;
  const sizes = variants.length > 0 && variants.every((v) => !v.shadeName && v.sizeLabel);
  const chosen = variants.find((v) => v.id === picked) ?? null;
  return (
    <Sheet visible={product !== null} onClose={onClose}>
      {(close) =>
        product ? (
          <View style={styles.body}>
            <Text style={styles.kicker}>{`${product.brand} · ${product.name}`.toUpperCase()}</Text>
            <Text style={styles.title} accessibilityRole="header">
              {sizes ? 'Which size?' : 'Which shade?'}
            </Text>
            <Text style={styles.small}>{`Beauty Shelf knows ${variants.length} ${sizes ? (variants.length === 1 ? 'size' : 'sizes') : variants.length === 1 ? 'shade' : 'shades'} so far.`}</Text>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {variants.map((v) => {
                const on = v.id === picked;
                return (
                  <Pressable
                    key={v.id}
                    onPress={() => {
                      setPicked(v.id);
                      setOther(null);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on, checked: on }}
                    style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
                  >
                    <Text style={styles.chipLabel}>{nameOf(v)}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                onPress={() => {
                  setPicked(null);
                  setOther((o) => o ?? '');
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: other !== null, checked: other !== null }}
                style={({ pressed }) => [styles.chip, styles.dashed, other !== null && styles.chipOn, pressed && styles.pressed]}
              >
                <Text style={styles.chipLabel}>Mine isn’t listed</Text>
              </Pressable>
            </View>
            {other !== null ? (
              <TextField autoCorrect={false} label={sizes ? 'Your size' : 'Your shade'} value={other} onChangeText={setOther} maxLength={120} autoFocus />
            ) : null}
            <Button
              label={
                chosen
                  ? `Add ${nameOf(chosen)} to ${where}`
                  : other?.trim()
                    ? `Add ${other.trim()} to ${where}`
                    : `Choose a ${sizes ? 'size' : 'shade'}`
              }
              disabled={!chosen && !other?.trim()}
              onPress={() => (chosen ? close(() => onPick(chosen)) : other?.trim() ? close(() => onOther(other.trim())) : undefined)}
            />
            <View style={styles.second}>
              <TextAction
                label={`I’m not sure, add it without a ${sizes ? 'size' : 'shade'}`}
                onPress={() => close(() => (fallback ? onPick(fallback) : onOther(null)))}
              />
            </View>
          </View>
        ) : null
      }
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
  kicker: { ...text.caption, fontFamily: fonts.semibold, letterSpacing: 1, color: colors.inkSoft },
  title: { ...text.subheading, color: colors.ink },
  small: { ...text.caption, color: colors.inkSoft },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.sm },
  chip: { minHeight: 44, paddingHorizontal: space.md + 2, justifyContent: 'center', borderRadius: radius.full, borderWidth: 1, borderColor: colors.border },
  chipOn: { borderWidth: 2, borderColor: colors.ink },
  dashed: { borderStyle: 'dashed', borderColor: colors.ledge },
  chipLabel: { ...text.strong, color: colors.ink },
  second: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
