import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Used } from '@/domain/journal';
import { ProductPhoto } from './product-photo';
import { openItem } from './ProductRow';
import { Bottle, Glass } from './shelf';

/** Narrower than this a product can't be made out: past it they stand closer, one behind the other. */
const LEAST = 22;

/** One product as large as its room allows, standing on the glass. */
export function UsedPicture({ product: p, width, height }: { product: Used; width: number; height: number }) {
  const drawn = <Bottle uri={p.own ? p.imageUrl : null} own={p.own} category={p.category} name={p.name} sub={p.variant} photoHeight={Math.min(height, width / 0.78)} />;
  if (!p.imageUrl || p.own) return drawn;
  return <ProductPhoto uri={p.imageUrl} style={{ width, height }} contentPosition="bottom" fallback={drawn} />;
}

/** What you used, all in one row on a glass shelf (D130). With `opens`, each one opens its page. */
export function UsedLedge({ products, height, widest, opens = false }: { products: readonly Used[]; height: number; widest: number; opens?: boolean }) {
  const [width, setWidth] = useState(0);
  const column = width / Math.max(products.length, 1);
  const each = Math.min(widest, Math.max(LEAST, column - 2));
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.row, { height }]}>
        {width
          ? products.map((p) => {
              const id = p.libraryItemId;
              const picture = <UsedPicture product={p} width={each} height={height} />;
              if (!opens) return <View key={p.key} style={[styles.column, { width: column }]}>{picture}</View>;
              return (
                <Pressable
                  key={p.key}
                  disabled={!id}
                  onPress={() => id && openItem(id)}
                  accessibilityRole={id ? 'button' : 'image'}
                  accessibilityLabel={[p.brand, p.name, p.variant].filter(Boolean).join(', ')}
                  style={({ pressed }) => [styles.column, { width: column }, pressed && styles.pressed]}
                >
                  {picture}
                </Pressable>
              );
            })
          : null}
      </View>
      <Glass />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  column: { height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  pressed: { opacity: 0.6 },
});
