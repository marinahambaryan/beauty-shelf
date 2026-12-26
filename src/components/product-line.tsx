import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';

import type { ProductCategory } from '@/domain/library';
import { colors, space, text } from '@/theme/tokens';
import { Bottle } from './shelf';
import { Text, TEXT_GROWS_LITTLE } from './text';

/** What a row shows of a product, from your library or from the catalogue. */
export type Shown = { brand: string; name: string; variant?: string | null; category: ProductCategory; imageUrl: string | null; ownPhoto?: boolean };

/**
 * One product in a list (D127): its picture, brand and shade, name and a line about it. The row
 * opens the product; what you can do with it sits beside it, not inside: a button can't hold a button.
 */
export function ProductLine({
  product: p,
  sub,
  onPress,
  hint,
  right,
  actions,
  onAction,
  lines = 1,
}: {
  product: Shown;
  sub?: ReactNode;
  onPress?: () => void;
  /** The line in words, when `sub` isn't plain text. */
  hint?: string;
  right?: ReactNode;
  /** Swipe actions, for screen readers and Switch Control. */
  actions?: readonly { key: string; label: string }[];
  onAction?: (key: string) => void;
  /** For names that are cut off in one. */
  lines?: number;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessible
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={[[p.brand, p.name, p.variant].filter(Boolean).join(', '), hint ?? (typeof sub === 'string' ? sub : null)].filter(Boolean).join('. ')}
        accessibilityActions={actions?.map((a) => ({ name: a.key, label: a.label }))}
        onAccessibilityAction={onAction ? (e: AccessibilityActionEvent) => onAction(e.nativeEvent.actionName) : undefined}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={styles.thumb}>
          <Bottle uri={p.imageUrl} own={p.ownPhoto} category={p.category} name={p.name} scale={0.55} photoHeight={50} />
        </View>
        <View style={styles.words}>
          <Text style={styles.brand} numberOfLines={1}>
            {[p.brand, p.variant].filter(Boolean).join(' · ')}
          </Text>
          <Text style={styles.name} numberOfLines={lines}>
            {p.name}
          </Text>
          {typeof sub === 'string' ? (
            <Text style={styles.sub} numberOfLines={1}>
              {sub}
            </Text>
          ) : (
            sub
          )}
        </View>
      </Pressable>
      {right}
    </View>
  );
}

/** The outlined button at the end of a row: "Got it", "Rate". */
export function RowButton({ label, onPress, busy = false, accessibilityLabel }: { label: string; onPress: () => void; busy?: boolean; accessibilityLabel: string }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy }}
      style={({ pressed }) => [styles.button, (pressed || busy) && styles.pressed]}
    >
      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.buttonLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 74, borderBottomWidth: 1, borderColor: colors.rule },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  thumb: { width: 52, height: 56, borderRadius: 10, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  words: { flex: 1, minWidth: 0 },
  brand: { ...text.small, color: colors.inkSoft },
  name: { ...text.label, color: colors.ink },
  sub: { ...text.small, color: colors.inkSoft, marginTop: 1 },
  button: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: 22, borderWidth: 1.5, borderColor: colors.ink, justifyContent: 'center' },
  buttonLabel: { ...text.strongSm, color: colors.ink },
  pressed: { opacity: 0.55 },
});
