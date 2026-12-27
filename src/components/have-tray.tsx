import * as Haptics from 'expo-haptics';
import { useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { PanResponder, ScrollView, StyleSheet, View } from 'react-native';

import { CATEGORIES, categoryLabel, type ProductCategory } from '@/domain/library';
import { useMore } from '@/lib/use-more';
import { colors, radius, space, text } from '@/theme/tokens';
import { Icon } from './icons';
import { Bottle } from './shelf';
import { Chips, Notice } from './ui';
import { Text, TEXT_GROWS_LITTLE } from './text';

/** Hold a product this long and it lifts out of the tray to be dragged. */
const LIFT_AFTER_MS = 250;
/** Moving further than this before it lifts means you meant to scroll or tap. */
const SLOP = 10;
/** The tray's height above the safe area. */
export const TRAY_HEIGHT = 233;

export type TrayItem = {
  key: string;
  name: string;
  category: ProductCategory;
  uri: string | null;
  /** The photo is the person's own: drawn as a Polaroid (D63). */
  own?: boolean;
  sub: string | null;
  /** Brand, name and shade, for screen readers. */
  label: string;
};

type Point = { x: number; y: number };

const tick = () => {
  if (process.env.EXPO_OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

/**
 * The tray (D41, D126): what's open besides your routine, in a strip along the bottom while you edit the
 * routine. Tap one to put it in the next spot on the shelf; touch and hold to lift it and
 * drag it up onto the spot you want. Category chips narrow a long Have. Products already
 * on the routine aren't in the tray.
 */
export function HaveTray({
  items,
  full,
  bottomInset,
  onAdd,
  onLift,
  onMove,
  onDrop,
}: {
  items: readonly TrayItem[];
  /** The routine holds 18: adding is refused with a note. */
  full: boolean;
  bottomInset: number;
  onAdd: (item: TrayItem) => void;
  /** Where the finger is, in window coordinates. */
  onLift: (item: TrayItem, at: Point) => void;
  onMove: (at: Point) => void;
  /** `above` is true when the finger let go above the tray, i.e. over the shelf. */
  onDrop: (item: TrayItem, at: Point, above: boolean) => void;
}) {
  const [filter, setFilter] = useState<ProductCategory | null>(null);
  const tray = useRef<ComponentRef<typeof View>>(null);
  const top = useRef(Number.POSITIVE_INFINITY);

  const categories = useMemo(() => {
    const seen = new Set(items.map((i) => i.category));
    return CATEGORIES.filter((c) => seen.has(c));
  }, [items]);
  const shown = filter ? items.filter((i) => i.category === filter) : items;
  const more = useMore(filter ?? 'all', shown.length, true);

  return (
    <View
      ref={tray}
      onLayout={() => tray.current?.measureInWindow((_x, y) => (top.current = y))}
      style={[styles.tray, { height: TRAY_HEIGHT + bottomInset, paddingBottom: bottomInset }]}
      accessibilityLabel="Also open"
    >
      <View style={styles.head}>
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.title} accessibilityRole="header">{`Also open · ${items.length}`}</Text>
        {full || items.length === 0 ? null : <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.hint}>Tap to add, or hold and drag up</Text>}
      </View>
      {categories.length > 1 && !full ? (
        <View style={styles.chips}>
          <Chips
            scroll
            options={categories.map((c) => ({ value: c, label: categoryLabel[c] }))}
            value={filter}
            onChange={setFilter}
            onClear={() => setFilter(null)}
            accessibilityLabel="Show only"
          />
        </View>
      ) : null}
      {full ? (
        <View style={styles.full}>
          <Notice tone="info">Your routine holds 18 products. Remove one to add another.</Notice>
        </View>
      ) : items.length === 0 ? (
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.empty}>Everything open is in your routine.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} onScroll={more.onScroll} onContentSizeChange={more.onContentSizeChange} scrollEventThrottle={16}>
          {shown.slice(0, more.count).map((item) => (
            <TrayCard
              key={item.key}
              item={item}
              onAdd={() => {
                tick();
                onAdd(item);
              }}
              onLift={(at) => {
                tick();
                onLift(item, at);
              }}
              onMove={onMove}
              onDrop={(at, commit) => onDrop(item, at, commit && at.y < top.current - 8)}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function TrayCard({
  item,
  onAdd,
  onLift,
  onMove,
  onDrop,
}: {
  item: TrayItem;
  onAdd: () => void;
  onLift: (at: Point) => void;
  onMove: (at: Point) => void;
  onDrop: (at: Point, commit: boolean) => void;
}) {
  // The responder lives for the card's lifetime; it reads the latest callbacks through a ref.
  const props = useRef({ onAdd, onLift, onMove, onDrop });
  useLayoutEffect(() => {
    props.current = { onAdd, onLift, onMove, onDrop };
  });
  const state = useRef({ timer: null as ReturnType<typeof setTimeout> | null, lifted: false, start: { x: 0, y: 0 } });
  const cancelTimer = () => {
    if (state.current.timer) clearTimeout(state.current.timer);
    state.current.timer = null;
  };

  // The handlers only read the refs when the card is touched, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      // Until it lifts, the strip may scroll; once lifted, the drag keeps the touch.
      onPanResponderTerminationRequest: () => !state.current.lifted,
      onPanResponderGrant: (e) => {
        cancelTimer();
        state.current.lifted = false;
        state.current.start = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
        state.current.timer = setTimeout(() => {
          state.current.timer = null;
          state.current.lifted = true;
          props.current.onLift(state.current.start);
        }, LIFT_AFTER_MS);
      },
      onPanResponderMove: (_e, g) => {
        const at = { x: state.current.start.x + g.dx, y: state.current.start.y + g.dy };
        if (state.current.lifted) props.current.onMove(at);
        else if (Math.abs(g.dx) > SLOP || Math.abs(g.dy) > SLOP) cancelTimer();
      },
      onPanResponderRelease: (_e, g) => {
        const at = { x: state.current.start.x + g.dx, y: state.current.start.y + g.dy };
        const wasTimer = state.current.timer !== null;
        cancelTimer();
        if (state.current.lifted) {
          state.current.lifted = false;
          props.current.onDrop(at, true);
        } else if (wasTimer && Math.abs(g.dx) <= SLOP && Math.abs(g.dy) <= SLOP) {
          props.current.onAdd();
        }
      },
      onPanResponderTerminate: () => {
        cancelTimer();
        if (state.current.lifted) {
          state.current.lifted = false;
          props.current.onDrop(state.current.start, false);
        }
      },
    }),
  );

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={`Add ${item.label} to your routine`}
      accessibilityHint="Puts it in the next spot. Or touch and hold, then drag it into your routine."
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'activate' && onAdd()}
      accessibilityActions={[{ name: 'activate' }]}
      style={styles.card}
      {...responder.panHandlers}
    >
      <View style={styles.cardArt}>
        <Bottle uri={item.uri} own={item.own} category={item.category} name={item.name} sub={item.sub} photoHeight={70} scale={0.62} />
        {/* The whole card adds it; the + says so. */}
        <View style={styles.plus}>
          <Icon name="plus" size={12} strokeWidth={3} color={colors.ground} />
        </View>
      </View>
      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.cardName} numberOfLines={1}>
        {item.name}
      </Text>
    </View>
  );
}

/** What the page draws under your finger while a product is lifted out of the tray. */
export function TrayGhost({ item }: { item: TrayItem }) {
  return (
    <View style={styles.ghost} pointerEvents="none">
      <Bottle uri={item.uri} own={item.own} category={item.category} name={item.name} sub={item.sub} photoHeight={96} />
    </View>
  );
}

const styles = StyleSheet.create({
  tray: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.ground,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    boxShadow: '0 -8px 24px rgba(0, 0, 0, 0.10)',
    // No handle at the top, as on a sheet: the tray stays put until Done.
    paddingTop: 20,
    zIndex: 5,
  },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: space.xl },
  title: { ...text.section, color: colors.ink },
  hint: { ...text.caption, color: colors.inkSoft },
  chips: { marginTop: 10, paddingHorizontal: space.xl },
  strip: { gap: 10, paddingHorizontal: space.xl, paddingTop: space.md },
  card: { width: 76 },
  cardArt: {
    height: 96,
    borderRadius: 14,
    backgroundColor: colors.wash,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 10,
    overflow: 'hidden',
  },
  plus: { position: 'absolute', top: 6, left: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  cardName: { ...text.smallStrong, color: colors.ink, marginTop: 6 },
  empty: { ...text.bodySm, color: colors.inkSoft, paddingHorizontal: space.xl, paddingTop: space.lg },
  full: { paddingHorizontal: space.xl, paddingTop: space.md },
  ghost: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 20,
    borderRadius: radius.md,
    boxShadow: '0 18px 30px rgba(0, 0, 0, 0.22)',
    transform: [{ rotate: '-4deg' }, { scale: 1.08 }],
  },
});
