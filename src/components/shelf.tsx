import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { ProductCategory } from '@/domain/library';
import { bottleWidth, packLedges } from '@/domain/shelf';
import { colors, fonts, space, type } from '@/theme/tokens';

type Shape = { w: number; h: number; r: [number, number, number, number]; capW: number; capH: number; capR: number };

/** Container proportions per category (from the Apothecary mockups): lipstick, dropper, flacon, tube, tub, brush, box. */
const SHAPES: Record<ProductCategory, Shape> = {
  makeup: { w: bottleWidth.makeup, h: 54, r: [2, 2, 2, 2], capW: 20, capH: 22, capR: 3 },
  skincare: { w: bottleWidth.skincare, h: 64, r: [8, 8, 6, 6], capW: 12, capH: 22, capR: 3 },
  fragrance: { w: bottleWidth.fragrance, h: 62, r: [10, 10, 10, 10], capW: 26, capH: 20, capR: 3 },
  haircare: { w: bottleWidth.haircare, h: 70, r: [14, 14, 6, 6], capW: 16, capH: 14, capR: 3 },
  body: { w: bottleWidth.body, h: 30, r: [6, 6, 6, 6], capW: 62, capH: 12, capR: 3 },
  tools: { w: bottleWidth.tools, h: 72, r: [7, 7, 3, 3], capW: 22, capH: 24, capR: 11 },
  other: { w: bottleWidth.other, h: 56, r: [4, 4, 4, 4], capW: 24, capH: 12, capR: 3 },
};

/**
 * A product on the shelf: its photo when there is one. Until then, a plain neutral
 * container shaped by its category — black cap, stone body — with a paper label printed
 * with the product's name and shade. No invented colours: it only stands in for the photo.
 * Decorative for screen readers; the caller carries the words.
 */
export function Bottle({
  uri,
  category,
  name,
  sub,
  scale = 1,
  photoHeight = 96,
}: {
  uri: string | null;
  category: ProductCategory;
  name: string;
  sub?: string | null;
  scale?: number;
  photoHeight?: number;
}) {
  if (uri) {
    return (
      <View style={{ width: photoHeight * 0.7, height: photoHeight }} accessible={false}>
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
      </View>
    );
  }
  const s = SHAPES[category];
  const k = (n: number) => Math.round(n * scale);
  const labelW = Math.max(k(s.w) - k(8), k(14));
  // Print only what fits whole, like a real label: the first word of the name, then the shade or size.
  const fits = (text: string, size: number) => text.length * size * 0.62 <= labelW - 6;
  const word = name.trim().split(/\s+/)[0] ?? '';
  const title = fits(word, 6 * scale) ? word : '';
  const subtitle = sub && fits(sub, 5 * scale) ? sub : '';
  return (
    <View style={styles.bottle} accessible={false} importantForAccessibility="no-hide-descendants">
      <View
        style={{
          width: k(s.capW),
          height: k(s.capH),
          backgroundColor: colors.ink,
          borderTopLeftRadius: k(s.capR),
          borderTopRightRadius: k(s.capR),
          borderBottomLeftRadius: 1,
          borderBottomRightRadius: 1,
        }}
      />
      <View
        style={[
          styles.body,
          {
            width: k(s.w),
            height: k(s.h),
            borderTopLeftRadius: k(s.r[0]),
            borderTopRightRadius: k(s.r[1]),
            borderBottomRightRadius: k(s.r[2]),
            borderBottomLeftRadius: k(s.r[3]),
          },
        ]}
      >
        {labelW >= 14 && k(s.h) >= 24 ? (
          <View style={[styles.label, { width: labelW }]}>
            <Text style={[styles.labelText, { fontSize: 6 * scale }]} numberOfLines={1} ellipsizeMode="clip">
              {title}
            </Text>
            <View style={styles.labelRule} />
            <Text style={[styles.labelSub, { fontSize: 5 * scale }]} numberOfLines={1} ellipsizeMode="clip">
              {subtitle}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Items standing on a pale glass shelf, bottoms aligned on its edge. */
export function GlassShelf({ children, height = 118 }: { children?: ReactNode; height?: number }) {
  return (
    <View>
      <View style={[styles.row, { height }]}>{children}</View>
      <Glass />
    </View>
  );
}

/** The glass edge and its pale reflection below, as drawn in the design. */
export function Glass({ ledge = false }: { ledge?: boolean }) {
  // The routine's ledge, as on the Home wireframe: a pale grey plank with a soft shadow under it.
  if (ledge) return <View accessible={false} style={styles.ledge} />;
  return (
    <View accessible={false}>
      <View style={styles.glass} />
      <View style={styles.glassShadow} />
    </View>
  );
}

export type ShelfProduct = {
  key: string;
  uri: string | null;
  category: ProductCategory;
  name: string;
  sub?: string | null;
  /** Handwriting on the glass above the product. */
  note?: string | null;
  /** What a screen reader says for the product. */
  label: string;
  onPress?: () => void;
  /** A small tag hanging over the product when it needs you: "3 wks", "opened?". */
  tag?: ShelfTag;
};

export type ShelfTag = { label: string; strong: boolean; onPress: () => void; accessibilityLabel: string };

/** A small tag on a string, hanging over a product that needs you. */
export function ShelfTagView({ tag }: { tag: ShelfTag }) {
  return (
    <Pressable
      onPress={tag.onPress}
      accessibilityRole="button"
      accessibilityLabel={tag.accessibilityLabel}
      hitSlop={8}
      style={({ pressed }) => [styles.tagWrap, pressed && styles.pressed]}
    >
      <View style={[styles.tag, tag.strong ? styles.tagStrong : styles.tagLight]}>
        <Text style={[styles.tagText, tag.strong && styles.tagTextStrong]} numberOfLines={1}>
          {tag.label}
        </Text>
      </View>
      <View style={styles.tagString} />
    </Pressable>
  );
}

/** Room above the products for a hanging tag and its string. */
const TAG_SPACE = 34;

/** Draws one product's column yourself (e.g. to make it draggable); gets the photo height the ledge chose. */
export type RenderShelfItem = (product: ShelfProduct, photoHeight: number) => ReactNode;

/** Fills ledges by how much room each product takes (domain/shelf.ts): small makeup packs tighter than bottles. */
export function ledgesOf<T extends { category: ProductCategory }>(items: readonly T[]): T[][] {
  return packLedges(items);
}

/**
 * One glass ledge of products, each with its handwritten note above it and a little
 * arrow pointing down at it. Notes alternate tilt and height so neighbours don't collide.
 * `routine` draws it the way Home's wireframe does: a grey ledge, notes written under it.
 */
export function ShelfLedge({
  products,
  renderItem,
  routine = false,
}: {
  products: readonly ShelfProduct[];
  renderItem?: RenderShelfItem;
  routine?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const n = Math.max(products.length, 1);
  const hasNotes = products.some((p) => p.note);
  const column = width / n;
  // Photos stand as tall as their column allows (a photo is about 0.7 as wide as it is tall),
  // so six on a ledge shrink to fit; before layout, a guess by count.
  const byCount = n >= 6 ? 78 : n === 5 ? 92 : n === 4 ? 112 : n === 3 ? 132 : 146;
  const photoHeight = width > 0 ? Math.min(146, Math.floor((column - 6) / 0.7)) : byCount;
  const noteWidth = Math.min(column + 28, 150);
  const hasTags = products.some((p) => p.tag);

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {routine ? null : hasNotes ? <View style={styles.noteZone} /> : <View style={styles.noNotes} />}
      <View style={[styles.row, { height: photoHeight + 6 + (hasTags ? TAG_SPACE : 0) }]}>
        {products.map((p) =>
          renderItem ? (
            <View key={p.key} style={styles.column}>
              {renderItem(p, photoHeight)}
            </View>
          ) : (
          <View key={p.key} style={styles.column}>
            {p.tag ? <ShelfTagView tag={p.tag} /> : null}
            <Pressable
              onPress={p.onPress}
              disabled={!p.onPress}
              accessibilityRole={p.onPress ? 'button' : undefined}
              accessibilityLabel={p.note ? `${p.label}. Note: ${p.note}` : p.label}
              style={({ pressed }) => [styles.product, pressed && styles.pressed]}
            >
              <Bottle uri={p.uri} category={p.category} name={p.name} sub={p.sub} photoHeight={photoHeight} />
            </Pressable>
          </View>
          ),
        )}
      </View>
      <Glass ledge={routine} />
      {routine ? (
        <View style={styles.notesBelow} accessible={false} importantForAccessibility="no-hide-descendants">
          {products.map((p, i) => (
            <View key={`note-${p.key}`} style={styles.column}>
              {p.note ? (
                <Text
                  numberOfLines={1}
                  style={[styles.noteBelow, { transform: [{ rotate: i % 2 === 1 ? '2deg' : '-3deg' }] }]}
                >
                  {p.note}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {width > 0 && !routine
        ? products.map((p, i) => {
            if (!p.note) return null;
            const center = column * i + column / 2;
            const left = Math.min(Math.max(center - noteWidth / 2, -4), width - noteWidth + 4);
            const odd = i % 2 === 1;
            return (
              <View
                key={`note-${p.key}`}
                pointerEvents="none"
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                style={[styles.note, { left, width: noteWidth, top: odd ? 16 : 0 }]}
              >
                <Text style={[styles.noteText, { transform: [{ rotate: odd ? '3deg' : '-4deg' }] }]}>
                  {p.note}
                </Text>
                <Svg
                  width={30}
                  height={odd ? 24 : 32}
                  viewBox="0 0 40 44"
                  style={{ transform: [{ scaleX: odd ? -1 : 1 }] }}
                >
                  <Path
                    d="M6 3c10 4 18 14 19 33M19 30l6 7 4-8"
                    stroke={colors.ink}
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                </Svg>
              </View>
            );
          })
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bottle: { alignItems: 'center' },
  body: {
    backgroundColor: colors.bottle,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: 'inset 0 0 0 1px rgba(0, 0, 0, 0.06)',
  },
  label: {
    paddingVertical: 4,
    paddingHorizontal: 3,
    backgroundColor: colors.ground,
    gap: 2,
    boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.06)',
  },
  labelText: { fontFamily: fonts.semibold, lineHeight: 7, color: colors.ink },
  labelRule: { height: 1, backgroundColor: 'rgba(17, 17, 17, 0.25)' },
  labelSub: { fontFamily: fonts.regular, lineHeight: 6, color: colors.inkSoft },
  row: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', paddingHorizontal: space.xs },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  product: { alignItems: 'center', justifyContent: 'flex-end' },
  tagWrap: { alignItems: 'center', marginBottom: -1 },
  tag: { height: 22, minWidth: 34, paddingHorizontal: 7, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  tagStrong: { backgroundColor: colors.ink },
  tagLight: { backgroundColor: colors.ground, borderWidth: 1.5, borderColor: colors.ink },
  tagText: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 0.2, color: colors.ink },
  tagTextStrong: { color: colors.ground },
  tagString: { width: 1, height: 11, backgroundColor: colors.ink },
  pressed: { opacity: 0.6 },
  ledge: {
    height: 9,
    backgroundColor: 'rgba(17, 17, 17, 0.04)',
    borderWidth: 1,
    borderColor: '#D4D4D1',
    borderRadius: 3,
    boxShadow: '0 7px 10px -7px rgba(0, 0, 0, 0.3)',
  },
  notesBelow: { height: 24, flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: space.xs },
  noteBelow: { fontFamily: fonts.hand, fontSize: 16, lineHeight: 17, color: '#2B2B2B', textAlign: 'center', paddingTop: 5, overflow: 'visible' },
  glass: { height: 5, backgroundColor: colors.glass, borderRadius: 1, marginTop: 1 },
  glassShadow: { height: 5, backgroundColor: colors.glassShadow },
  noteZone: { height: 78 },
  noNotes: { height: space.lg },
  note: { position: 'absolute', alignItems: 'center' },
  // Tilted handwriting: let tall letters rise past the line box instead of being clipped.
  noteText: { ...type.hand, textAlign: 'center', alignSelf: 'stretch', overflow: 'visible', paddingVertical: 4 },
});
