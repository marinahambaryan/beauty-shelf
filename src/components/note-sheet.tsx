import { useState } from 'react';
import { StyleSheet, TextInput, View, type ViewStyle } from 'react-native';

import { colors, fonts, radius, space, text } from '@/theme/tokens';
import { Sheet } from './sheet';
import { Button, TextAction } from './ui';
import { Text, TEXT_GROWS } from './text';

const webNoOutline = process.env.EXPO_OS === 'web' ? ({ outlineStyle: 'none' } as unknown as ViewStyle) : null;

/** Handwriting on the glass stays short: a word or two, like a label (the database allows 40). */
export const GLASS_NOTE_MAX = 40;

/**
 * The note on the glass above one product on the routine (D73), opened from its pill in edit mode.
 * Written in the handwriting it will have on the shelf. Save note, or Remove note when there is one.
 */
export function NoteSheet({
  product,
  onClose,
  onSave,
}: {
  product: { name: string; note: string | null } | null;
  onClose: () => void;
  onSave: (note: string | null) => void;
}) {
  return (
    <Sheet visible={product !== null} onClose={onClose}>
      {(close) => (product ? <NoteBody key={product.name} product={product} onDone={(note) => close(() => onSave(note))} /> : null)}
    </Sheet>
  );
}

function NoteBody({ product, onDone }: { product: { name: string; note: string | null }; onDone: (note: string | null) => void }) {
  const [value, setValue] = useState(product.note ?? '');
  const trimmed = value.trim();
  return (
    <View style={styles.body}>
      <Text style={styles.product} numberOfLines={1}>
        {product.name}
      </Text>
      <Text style={styles.title} accessibilityRole="header">
        Routine note
      </Text>
      <TextInput
        selectionColor={colors.ink}
        maxFontSizeMultiplier={TEXT_GROWS}
        value={value}
        onChangeText={setValue}
        placeholder="a word or two"
        placeholderTextColor={colors.inkMuted}
        maxLength={GLASS_NOTE_MAX}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => onDone(trimmed || null)}
        accessibilityLabel={`Routine note for ${product.name}`}
        style={[styles.input, webNoOutline]}
      />
      <Text style={styles.count}>{`Handwritten above it in your routine · ${value.length} of ${GLASS_NOTE_MAX}`}</Text>
      <Button label="Save note" onPress={() => onDone(trimmed || null)} disabled={trimmed === (product.note ?? '')} />
      {product.note ? (
        <View style={styles.remove}>
          <TextAction label="Remove note" tone="danger" onPress={() => onDone(null)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
  product: { ...text.caption, color: colors.inkSoft },
  title: { ...text.subheading, color: colors.ink, marginTop: -space.xs },
  input: {
    minHeight: 56,
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: radius.lg,
    paddingHorizontal: space.lg,
    fontFamily: fonts.hand,
    fontSize: 26,
    color: colors.inkHand,
  },
  count: { ...text.caption, color: colors.inkSoft, marginBottom: space.sm },
  remove: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
});
