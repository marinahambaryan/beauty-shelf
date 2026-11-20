import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ShopLink } from '@/data/catalog';
import { useShopLinks } from '@/data/queries';
import { colors, fonts, space, text } from '@/theme/tokens';
import { Icon } from './icons';

const CIRCLE = 44;
const STEP = CIRCLE + 8;
/** How far each circle sits below the one in front while they're stacked. */
const STACKED = 7;
/** Circles that show in the stack; the rest only appear when it fans out. */
const VISIBLE = 3;

/**
 * Where to buy (D44, option Q): the shops that sell a catalogue product, as a small stack of
 * initials on the photo's right edge. The stack is the button: tap it and the shops fan into a
 * column with their names; tap one to open its page, or tap the photo to fold them back.
 * Nothing shows until the product has a shop link. Put it last inside the photo area, which
 * must clip (`overflow: 'hidden'`); `top` keeps it clear of the buttons above.
 */
export function ShopStack({
  productId,
  productName,
  top,
  own,
}: {
  productId: string | null;
  productName: string;
  top: number;
  /** A product you added yourself: the one link you saved with it (D49). */
  own?: string | null;
}) {
  const fetched = useShopLinks(own ? null : productId).data ?? [];
  const links: ShopLink[] = own ? [ownLink(own)] : fetched;
  const [open, setOpen] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  const reduceMotion = useReduceMotion();

  useEffect(() => {
    Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: reduceMotion ? 0 : 280,
      easing: Easing.bezier(0.2, 0.8, 0.2, 1),
      useNativeDriver: true,
    }).start();
  }, [open, progress, reduceMotion]);

  if (links.length === 0) return null;
  const count = links.length === 1 ? '1 shop' : `${links.length} shops`;
  const visit = (link: ShopLink) => {
    setOpen(false);
    Linking.openURL(link.url).catch(() => undefined);
  };

  return (
    <>
      <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[StyleSheet.absoluteFill, styles.dim, { opacity: progress }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setOpen(false)}
          accessibilityRole="button"
          accessibilityLabel="Hide shops"
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        />
      </Animated.View>

      <View style={[styles.column, { top }]} pointerEvents="box-none">
        <ScrollView
          scrollEnabled={open}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
          pointerEvents={open ? 'auto' : 'box-none'}
          accessibilityRole="list"
          accessibilityLabel={`Where to buy ${productName}`}
          accessibilityElementsHidden={!open}
          importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
        >
          {links.map((link, i) => (
            <Animated.View
              key={link.id}
              style={[
                styles.item,
                {
                  zIndex: links.length - i,
                  opacity: i < VISIBLE ? 1 : progress,
                  transform: [
                    { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [i * (STACKED - STEP), 0] }) },
                    { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1 - Math.min(i, VISIBLE) * 0.06, 1] }) },
                  ],
                },
              ]}
            >
              <Pressable
                onPress={() => visit(link)}
                disabled={!open}
                accessibilityRole="link"
                accessibilityLabel={`${link.shop}, ${link.host}. Opens the shop.`}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Animated.View style={[styles.label, { opacity: progress }]}>
                  <Text style={styles.shop} numberOfLines={1}>
                    {link.shop}
                  </Text>
                  <Icon name="external" size={12} color={colors.ground} />
                </Animated.View>
                <View style={styles.circle}>
                  <Text style={styles.initial}>{initialOf(link.shop)}</Text>
                </View>
              </Pressable>
            </Animated.View>
          ))}
        </ScrollView>

        {/* Folded: the whole stack is one button. */}
        {!open ? (
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Where to buy: ${count}`}
            accessibilityHint="Shows the shops that sell it"
            hitSlop={8}
            style={styles.stackButton}
          >
            <Text style={styles.caption}>BUY</Text>
          </Pressable>
        ) : null}
      </View>
    </>
  );
}

const initialOf = (shop: string) => (shop.trim()[0] ?? '?').toUpperCase();

/** Whether the person asked their phone for less motion. */
function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => live && setReduce(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(246, 246, 244, 0.6)' },
  column: { position: 'absolute', right: space.lg, bottom: space.md, left: space.xxxl + space.lg },
  list: { alignItems: 'flex-end', gap: STEP - CIRCLE, paddingBottom: space.sm },
  item: { alignSelf: 'flex-end' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  label: {
    height: 30,
    maxWidth: 200,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: colors.ink,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  shop: { ...text.small, fontFamily: fonts.semibold, color: colors.ground, flexShrink: 1 },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    backgroundColor: colors.ink,
    borderWidth: 2,
    borderColor: colors.wash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontFamily: fonts.bold, fontSize: 16, color: colors.ground },
  // Covers the folded stack (and its "BUY" caption to the left) so one tap opens it.
  stackButton: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: CIRCLE + 64,
    height: CIRCLE + STACKED * (VISIBLE - 1) + 8,
    justifyContent: 'center',
    paddingLeft: 4,
  },
  caption: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1.2, color: colors.ink },
  pressed: { opacity: 0.6 },
});

/** The link saved with a product you added yourself, as a shop: "sephora.com". */
function ownLink(url: string): ShopLink {
  let host = url;
  try {
    host = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    // Keep the address as typed.
  }
  return { id: 'own', shop: host, url, host };
}
