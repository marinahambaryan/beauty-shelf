import { Image } from 'expo-image';
import { imageSource } from '@/lib/image-source';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { ProductCategory } from '@/domain/library';
import { bottleWidth, NOTE_PAD, packLedges, placeNotes } from '@/domain/shelf';
import { colors, fonts, space, type } from '@/theme/tokens';
import { ProductPhoto } from './product-photo';
import { Text, TEXT_GROWS_LITTLE } from './text';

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
  scale: wanted = 1,
  photoHeight: room,
  own = false,
}: {
  uri: string | null;
  category: ProductCategory;
  name: string;
  sub?: string | null;
  scale?: number;
  /** The height there is for it; a drawn container also shrinks to fit. */
  photoHeight?: number;
  /** The photo is the person's own: it stands as a Polaroid (D63). */
  own?: boolean;
}) {
  const photoHeight = room ?? 96;
  if (uri && own) return <Polaroid uri={uri} name={name} height={photoHeight} />;
  if (uri) {
    return (
      <View style={{ width: photoHeight * 0.7, height: photoHeight }} accessible={false}>
        {/* Bottom-aligned so a cut-out product stands on the glass instead of floating mid-air. */}
        <ProductPhoto
          uri={uri}
          style={StyleSheet.absoluteFill}
          contentPosition="bottom"
          fallback={
            <View style={styles.drawnInstead}>
              <Bottle uri={null} category={category} name={name} sub={sub} scale={wanted} photoHeight={photoHeight} />
            </View>
          }
        />
      </View>
    );
  }
  const s = SHAPES[category];
  const scale = room ? Math.min(wanted, room / (s.h + s.capH)) : wanted;
  const k = (n: number) => Math.round(n * scale);
  const labelW = Math.max(k(s.w) - k(8), k(14));
  // Print only what fits whole, like a real label: the first word of the name, then the shade or size.
  const fits = (text: string, size: number) => text.length * size * 0.62 <= labelW - 6;
  const word = name.trim().split(/\s+/)[0] ?? '';
  // A long first word is printed a little smaller before it's left out: an empty label looks broken.
  const titleSize = [6, 5, 4.4].find((size) => fits(word, size * scale)) ?? 6;
  const title = fits(word, titleSize * scale) ? word : '';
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
            <Text maxFontSizeMultiplier={1} style={[styles.labelText, { fontSize: titleSize * scale, lineHeight: 7 * Math.max(scale, 1) }]} numberOfLines={1} ellipsizeMode="clip">
              {title}
            </Text>
            {title || subtitle ? <View style={styles.labelRule} /> : null}
            <Text maxFontSizeMultiplier={1} style={[styles.labelSub, { fontSize: 5 * scale, lineHeight: 6 * Math.max(scale, 1) }]} numberOfLines={1} ellipsizeMode="clip">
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

/** The glass edge and its pale reflection below, as drawn in the design. Every shelf stands on it. */
export function Glass() {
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
  /** The photo is the person's own: drawn as a Polaroid (D63). */
  own?: boolean;
  category: ProductCategory;
  name: string;
  sub?: string | null;
  /** Handwriting on the glass above the product. */
  note?: string | null;
  /** While it's being dragged its note isn't drawn, but its space stays, so the shelf doesn't jump. */
  noteHidden?: boolean;
  /** What a tap does while the shelf is being rearranged: on Home, writing its note (D126). */
  onEditPress?: () => void;
  /** What a screen reader says for the product. */
  label: string;
  onPress?: () => void;
  /** How many of it are open, when it stands for more than itself: ×2 (D127). */
  times?: number;
  /** A small tag hanging over the product when it needs you: "3 wks", "opened?". */
  tag?: ShelfTag;
};

export type ShelfTag = { label: string; strong: boolean; onPress: () => void; accessibilityLabel: string };

/** ×2 on the corner of a product that stands for two. */
export function Times({ n }: { n: number }) {
  return (
    <View style={styles.times} accessible={false} pointerEvents="none">
      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.timesLabel}>{`×${n}`}</Text>
    </View>
  );
}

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
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.tagText, tag.strong && styles.tagTextStrong]} numberOfLines={1}>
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
 * Home's routine and Profile's shelves are drawn the same way.
 */
export function ShelfLedge({
  products,
  renderItem,
}: {
  products: readonly ShelfProduct[];
  renderItem?: RenderShelfItem;
}) {
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const n = Math.max(products.length, 1);
  const hasNotes = products.some((p) => p.note);
  const column = width / n;
  // Photos stand as tall as their column allows (a photo is about 0.7 as wide as it is tall),
  // so six on a ledge shrink to fit; before layout, a guess by count.
  const byCount = n >= 6 ? 78 : n === 5 ? 92 : n === 4 ? 112 : n === 3 ? 132 : 146;
  const photoHeight = width > 0 ? Math.min(146, Math.floor((column - 6) / 0.7)) : byCount;
  const notes = placeNotes(products.map((p) => p.note), width, Math.min(fontScale, TEXT_GROWS_LITTLE));
  const hasTags = products.some((p) => p.tag);

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {hasNotes ? <View style={{ height: NOTE_ZONE + (width > 0 ? notes.extra : 0) }} /> : <View style={styles.noNotes} />}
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
              <Bottle uri={p.uri} own={p.own} category={p.category} name={p.name} sub={p.sub} photoHeight={photoHeight} />
              {p.times ? <Times n={p.times} /> : null}
            </Pressable>
          </View>
          ),
        )}
      </View>
      <Glass />
      {width > 0
        ? products.map((p, i) => {
            const at = notes.notes[i];
            if (!at || p.noteHidden) return null;
            const odd = i % 2 === 1;
            // Written smaller, it also stops staggering, to keep the room (30 Nov).
            const long = !at.full;
            return (
              <View
                key={`note-${p.key}`}
                pointerEvents="none"
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                style={[styles.note, { left: at.left, width: at.width, top: odd && !long ? 16 : 0 }]}
              >
                <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE}
                  // One to spare, should a phone measure the words a little wider.
                  numberOfLines={at.lines + 1}
                  ellipsizeMode="tail"
                  style={[styles.noteText, long && [styles.noteTextLong, { fontSize: at.fontSize, lineHeight: at.lineHeight }], { transform: [{ rotate: odd ? '3deg' : '-4deg' }] }]}
                >
                  {p.note}
                </Text>
                <Svg
                  width={30}
                  height={long ? 18 : odd ? 24 : 32}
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

/** The room over a ledge for its notes and their arrows. */
const NOTE_ZONE = 78;

/** A few fixed tilts, picked by name, so a Polaroid always leans the same way. */
const TILTS = ['-3deg', '2deg', '-1.5deg', '3deg', '-2deg'];
const tiltOf = (name: string) => TILTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % TILTS.length] ?? '0deg';

/**
 * Your own photo as a small Polaroid leaning on the shelf (D63): a white frame, the photo,
 * and the product's name handwritten underneath when there's room. It says "this is yours"
 * and lets any snap look at home next to catalogue packshots.
 */
export function Polaroid({ uri, name, height }: { uri: string; name: string; height: number }) {
  const width = Math.round(height * 0.8);
  const pad = Math.max(3, Math.round(height * 0.05));
  const showName = height >= 60;
  const bottom = showName ? Math.round(height * 0.17) : pad;
  const caption = name.trim().split(/\s+/).slice(0, 2).join(' ');
  return (
    <View
      accessible={false}
      style={[styles.polaroid, { width, height, padding: pad, paddingBottom: bottom, transform: [{ rotate: tiltOf(name) }] }]}
    >
      <Image source={imageSource(uri)} style={styles.polaroidPhoto} contentFit="cover" transition={150} />
      {showName ? (
        <Text maxFontSizeMultiplier={1} numberOfLines={1} style={[styles.polaroidName, { left: pad, right: pad, bottom: 1, fontSize: Math.round(bottom * 0.78) }]}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  polaroid: { backgroundColor: colors.ground, borderRadius: 2, boxShadow: '0 3px 10px rgba(0, 0, 0, 0.16)' },
  polaroidPhoto: { flex: 1, backgroundColor: colors.tile },
  polaroidName: { position: 'absolute', fontFamily: fonts.hand, color: colors.inkHand, textAlign: 'center' },
  bottle: { alignItems: 'center' },
  drawnInstead: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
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
  times: { position: 'absolute', right: -8, top: 2, height: 22, paddingHorizontal: 7, borderRadius: 11, backgroundColor: colors.ink, justifyContent: 'center' },
  timesLabel: { fontFamily: fonts.bold, fontSize: 12, color: colors.ground },
  tagWrap: { alignItems: 'center', marginBottom: -1 },
  tag: { height: 22, minWidth: 34, paddingHorizontal: 7, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  tagStrong: { backgroundColor: colors.ink },
  tagLight: { backgroundColor: colors.ground, borderWidth: 1.5, borderColor: colors.ink },
  tagText: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 0.2, color: colors.ink },
  tagTextStrong: { color: colors.ground },
  tagString: { width: 1, height: 11, backgroundColor: colors.ink },
  pressed: { opacity: 0.6 },
  glass: { height: 5, backgroundColor: colors.glass, borderRadius: 1, marginTop: 1 },
  glassShadow: { height: 5, backgroundColor: colors.glassShadow },
  noNotes: { height: space.lg },
  note: { position: 'absolute', alignItems: 'center' },
  // Tilted handwriting: let tall letters rise past the line box instead of being clipped.
  noteText: { ...type.hand, textAlign: 'center', alignSelf: 'stretch', overflow: 'visible', paddingVertical: 4, paddingHorizontal: NOTE_PAD },
  noteTextLong: { paddingVertical: 2 },
});
