import * as Haptics from 'expo-haptics';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Animated, Easing, LayoutAnimation, PanResponder, Pressable, StyleSheet, View } from 'react-native';

import { moveId } from '@/domain/profile';
import { useReduceMotion } from '@/lib/reduce-motion';
import { colors, space } from '@/theme/tokens';
import { Icon } from './icons';
import { Bottle, ledgesOf, ShelfLedge, ShelfTagView, type ShelfProduct } from './shelf';

/** How long to hold a product before the shelf goes into edit mode and it lifts. */
const LIFT_AFTER_MS = 400;
/**
 * In edit mode a product lifts after this short hold, not at the first touch, so a swipe that
 * starts on a product still scrolls the page. Moving more than SLOP before then means scroll.
 */
const LIFT_IN_EDIT_MS = 140;
/** Moving further than this before it lifts means you meant to scroll or tap, not drag. */
const SLOP = 10;
/**
 * A new spot is taken only when the finger is clearly nearer to it than to the current one
 * (in px), so the others don't flicker back and forth between two spots under your finger.
 */
const SWITCH_MARGIN = 14;
/** How the others slide aside while you drag, and how long the product takes to settle when dropped. */
const REFLOW_MS = 180;
const SETTLE_MS = 160;
/** Held this close to the edge of what you see, the page scrolls: up to MAX_SCROLL px a frame at the very edge. */
const EDGE = 90;
const MAX_SCROLL = 14;

type Rect = { x: number; y: number; w: number; h: number };
type Drag = { key: string; from: number; to: number; rects: Map<string, Rect>; photoHeight: number };
type Host = ComponentRef<typeof View>;

/** Lets the Have tray (D41) drop a product onto the shelf at the spot under your finger. */
export type ShelfDropTarget = {
  /** Measures where the shelf is on screen; call when a drag from outside begins. */
  prepare: () => void;
  /** The index a product dropped at this window point would take, or null when it's off the shelf. */
  indexAt: (x: number, y: number) => number | null;
};

/** What the shelf needs from the page to scroll it while a product is held near an edge. */
export type ShelfPageScroll = {
  /** The part of the page you can see, in window points. */
  edges: () => { top: number; bottom: number };
  /** Scrolls by this much, or as far as the page goes; returns how far it went. */
  by: (dy: number) => number;
};

const tick = () => {
  if (process.env.EXPO_OS !== 'web') Haptics.selectionAsync().catch(() => {});
};
const thump = () => {
  if (process.env.EXPO_OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
};

/**
 * A shelf you rearrange like an iPhone home screen. Touch and hold any product: the
 * shelf starts to jiggle and that product lifts, so you can drag it straight away.
 * While it jiggles, every product can be dragged without waiting, and each shows a −
 * to take it off. Done (drawn by the page) stops the jiggling. Outside edit mode a tap
 * opens the product. Screen readers get Move earlier / Move later and Remove.
 */
export function DraggableShelf({
  products,
  onMove,
  onRemove,
  editing = false,
  onEditingChange,
  onDragChange,
  dropTarget,
  scroll,
  holdToDrag = true,
}: {
  products: readonly ShelfProduct[];
  onMove: (from: number, to: number) => void;
  /** Takes a product off the shelf (edit mode's − button). */
  onRemove?: (key: string) => void;
  /** Edit mode: the shelf jiggles, products drag at a touch and show −. */
  editing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  /** Lets the page stop scrolling while a product is held. */
  onDragChange?: (dragging: boolean) => void;
  dropTarget?: RefObject<ShelfDropTarget | null>;
  /** The page the shelf is on, so a product can be carried to a ledge you can't see yet. */
  scroll?: RefObject<ShelfPageScroll | null>;
  /**
   * Outside edit mode, a long press picks the product up as edit mode starts. Off while the shelf
   * shows only some of your products (a kind, D78): the press opens edit mode on the whole shelf.
   */
  holdToDrag?: boolean;
}) {
  const container = useRef<Host>(null);
  const rects = useRef(new Map<string, Rect>());
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [pan] = useState(() => new Animated.ValueXY());
  const [lift] = useState(() => new Animated.Value(1));
  const [wiggle] = useState(() => new Animated.Value(0));
  const reduceMotion = useReduceMotion();
  // Where the lifted product is, relative to where it was picked up (pan's value, readable).
  const offset = useRef({ x: 0, y: 0 });
  // How far the page scrolled under the finger since then, where the finger is, and the scrolling itself.
  const scrolled = useRef(0);
  const fingerY = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  // Set when the shelf itself takes over the touch from the product's cell (see shelfResponder).
  const handedOver = useRef(false);
  const keys = products.map((p) => p.key);
  const onScreen = useRef<Rect | null>(null);
  useImperativeHandle(dropTarget, () => ({
    prepare: () => container.current?.measureInWindow((x, y, w, h) => (onScreen.current = { x, y, w, h })),
    indexAt: (x, y) => {
      const box = onScreen.current;
      if (!box || x < box.x - 24 || x > box.x + box.w + 24 || y < box.y - 60 || y > box.y + box.h + 40) return null;
      const lx = x - box.x;
      const ly = y - box.y;
      let best = -1;
      let bestDist = Infinity;
      keys.forEach((k, i) => {
        const r = rects.current.get(k);
        if (!r) return;
        const dist = (r.x + r.w / 2 - lx) ** 2 + (r.y + r.h / 2 - ly) ** 2;
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      });
      if (best < 0) return keys.length;
      const r = rects.current.get(keys[best]!)!;
      return lx > r.x + r.w / 2 ? best + 1 : best;
    },
  }));
  const byKey = new Map(products.map((p) => [p.key, p]));

  // The jiggle: one shared back-and-forth, mirrored on every other product so they don't move in step.
  // With Reduce Motion on they stand still; the − on each still says it's edit mode.
  useEffect(() => {
    if (!editing || reduceMotion) {
      wiggle.stopAnimation();
      wiggle.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(wiggle, { toValue: 1, duration: 110, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(wiggle, { toValue: -1, duration: 220, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(wiggle, { toValue: 0, duration: 110, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [editing, wiggle, reduceMotion]);

  const update = (next: Drag | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  const pickUp = (key: string, photoHeight: number) => {
    const from = keys.indexOf(key);
    if (from < 0) return;
    if (!editing && !holdToDrag) {
      thump();
      onEditingChange?.(true);
      return;
    }
    if (!editing) {
      thump();
      onEditingChange?.(true);
    } else {
      tick();
    }
    pan.setValue({ x: 0, y: 0 });
    offset.current = { x: 0, y: 0 };
    scrolled.current = 0;
    fingerY.current = null;
    handedOver.current = false;
    lift.setValue(1);
    Animated.spring(lift, { toValue: 1.12, friction: 6, tension: 160, useNativeDriver: true }).start();
    onDragChange?.(true);
    // Drop targets are where products stood when you picked one up, so they don't shift under your finger.
    update({ key, from, to: from, rects: new Map(rects.current), photoHeight });
  };

  const stopScrolling = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };
  /** One step of scrolling while the finger is near an edge; goes on by itself until it leaves the edge. */
  const scrollStep = () => {
    frame.current = null;
    const page = scroll?.current;
    const y = fingerY.current;
    if (!page || y === null || !dragRef.current) return;
    const { top, bottom } = page.edges();
    const pull = y < top + EDGE ? (y - top - EDGE) / EDGE : y > bottom - EDGE ? (y - bottom + EDGE) / EDGE : 0;
    if (!pull) return;
    const moved = page.by(Math.max(-1, Math.min(1, pull)) * MAX_SCROLL);
    if (!moved) return;
    scrolled.current += moved;
    // Through the ref: the shelf has drawn itself again since this was scheduled.
    handlers.current.hover(offset.current.x, offset.current.y, y);
  };

  const hover = (dx: number, dy: number, windowY: number) => {
    const d = dragRef.current;
    const start = d?.rects.get(d.key);
    if (!d || !start) return;
    offset.current = { x: dx, y: dy };
    // Lifting one that stands near an edge doesn't scroll until you move it.
    fingerY.current = Math.hypot(dx, dy) > SLOP * 2 ? windowY : null;
    if (frame.current === null && fingerY.current !== null) frame.current = requestAnimationFrame(() => handlers.current.scrollStep());
    const down = dy + scrolled.current;
    pan.setValue({ x: dx, y: down });
    const px = start.x + start.w / 2 + dx;
    const py = start.y + start.h / 2 + down;
    // Rows count more than columns: a product is dropped on the ledge your finger is on.
    const distTo = (r: Rect) => Math.hypot(r.x + r.w / 2 - px, (r.y + r.h / 2 - py) * 1.6);
    let best = d.to;
    let bestDist = Infinity;
    keys.forEach((k, i) => {
      const r = d.rects.get(k);
      if (!r) return;
      const dist = distTo(r);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    const current = d.rects.get(keys[d.to] ?? d.key);
    if (best !== d.to && (!current || distTo(current) - bestDist > SWITCH_MARGIN)) {
      tick();
      // The others slide into their new places instead of jumping.
      if (!reduceMotion) LayoutAnimation.configureNext({ duration: REFLOW_MS, update: { type: 'easeInEaseOut' }, create: { type: 'easeInEaseOut', property: 'opacity' } });
      update({ ...d, to: best });
    }
  };

  const drop = (commit: boolean) => {
    stopScrolling();
    fingerY.current = null;
    const d = dragRef.current;
    if (!d) return;
    if (!commit && d.to !== d.from) {
      // The others go back to their places while the product does.
      if (!reduceMotion) LayoutAnimation.configureNext({ duration: REFLOW_MS, update: { type: 'easeInEaseOut' } });
      update({ ...d, to: d.from });
    }
    const finish = () => {
      // Nothing to animate: the copy you saw while dragging already stands in the new order.
      update(null);
      pan.setValue({ x: 0, y: 0 });
      lift.setValue(1);
      onDragChange?.(false);
      if (commit && d.to !== d.from) onMove(d.from, d.to);
    };
    // It settles into its spot (or back where it came from) before the shelf takes it back.
    const start = d.rects.get(d.key);
    const spot = d.rects.get(keys[commit ? d.to : d.from] ?? d.key);
    if (reduceMotion || !start || !spot) return finish();
    Animated.parallel([
      Animated.timing(pan, { toValue: { x: spot.x - start.x, y: spot.y + spot.h - (start.y + start.h) }, duration: SETTLE_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(lift, { toValue: 1, duration: SETTLE_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start(finish);
  };

  // Once a product is lifted, the shelf takes the touch over from its cell.
  const handlers = useRef({ hover, drop, scrollStep });
  useLayoutEffect(() => {
    handlers.current = { hover, drop, scrollStep };
  });
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );
  const base = useRef({ x: 0, y: 0 });
  // The handlers only read the refs while a product is dragged, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [shelfResponder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: () => {
        if (!dragRef.current || handedOver.current) return false;
        handedOver.current = true;
        return true;
      },
      onPanResponderGrant: () => {
        base.current = { ...offset.current };
      },
      onPanResponderMove: (_e, g) => handlers.current.hover(base.current.x + g.dx, base.current.y + g.dy, g.moveY),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: () => {
        handedOver.current = false;
        handlers.current.drop(true);
      },
      onPanResponderTerminate: () => {
        handedOver.current = false;
        handlers.current.drop(false);
      },
    }),
  );

  // A touch belongs to the exact view it started on, and stops arriving when that view goes away.
  // So while you drag, the shelf you touched stays as it was, out of sight, and a copy on top
  // shows the order it would have if you let go now.
  // Tags step aside in edit mode, like badges on a jiggling home screen.
  const dressed = products.map((p) => ({ ...p, tag: editing ? undefined : p.tag }));
  const preview = drag
    ? moveId(keys, drag.from, drag.to).flatMap((k) => {
        const p = dressed.find((d) => d.key === k);
        return p ? [{ ...p, noteHidden: drag.key === k }] : [];
      })
    : null;
  const lifted = drag ? byKey.get(drag.key) : undefined;
  const start = drag ? drag.rects.get(drag.key) : undefined;

  const ledges = (items: ShelfProduct[], copy: boolean) =>
    ledgesOf(items).map((ledge, i) => (
      <ShelfLedge
        key={i}
        products={ledge}
        renderItem={(p, photoHeight) => {
          const index = keys.indexOf(p.key);
          return (
            <DragCell
              product={p}
              index={index}
              count={keys.length}
              photoHeight={photoHeight}
              placeholder={copy && drag?.key === p.key}
              editing={editing}
              wiggle={wiggle}
              mirrored={index % 2 === 1}
              container={container}
              onMeasure={(r) => {
                if (!copy) rects.current.set(p.key, r);
              }}
              onLift={() => pickUp(p.key, photoHeight)}
              isHandedOver={() => handedOver.current}
              onHover={hover}
              onDrop={drop}
              onRemove={onRemove ? () => onRemove(p.key) : undefined}
              onStep={(by) => {
                const to = index + by;
                if (to >= 0 && to < keys.length) onMove(index, to);
              }}
            />
          );
        }}
      />
    ));

  return (
    <View ref={container} {...shelfResponder.panHandlers}>
      <View style={[styles.shelves, drag && styles.outOfSight]}>{ledges(dressed, false)}</View>
      {preview ? (
        <View style={[styles.shelves, styles.copy]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {ledges(preview, true)}
        </View>
      ) : null}
      {lifted && start && drag ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.lifted,
            { left: start.x, top: start.y, width: start.w, height: start.h },
            { transform: [{ translateX: pan.x }, { translateY: pan.y }, { scale: lift }] },
          ]}
        >
          {/* A soft shadow on the glass under it, instead of a box around it. */}
          <View style={styles.liftShadow} />
          <Bottle uri={lifted.uri} own={lifted.own} category={lifted.category} name={lifted.name} sub={lifted.sub} photoHeight={drag.photoHeight} />
        </Animated.View>
      ) : null}
    </View>
  );
}

function DragCell({
  product,
  index,
  count,
  photoHeight,
  placeholder,
  editing,
  wiggle,
  mirrored,
  container,
  onMeasure,
  onLift,
  isHandedOver,
  onHover,
  onDrop,
  onRemove,
  onStep,
}: {
  product: ShelfProduct;
  index: number;
  count: number;
  photoHeight: number;
  placeholder: boolean;
  editing: boolean;
  wiggle: Animated.Value;
  mirrored: boolean;
  container: RefObject<Host | null>;
  onMeasure: (r: Rect) => void;
  onLift: () => void;
  /** True once the shelf has taken the touch over (the cell then lets go without dropping). */
  isHandedOver: () => boolean;
  onHover: (dx: number, dy: number, windowY: number) => void;
  onDrop: (commit: boolean) => void;
  onRemove?: () => void;
  onStep: (by: -1 | 1) => void;
}) {
  const self = useRef<Host>(null);
  // The responder lives for the cell's lifetime; it reads the latest props through a ref.
  const props = useRef({ onLift, isHandedOver, onHover, onDrop, onPress: product.onPress, editing });
  useLayoutEffect(() => {
    props.current = { onLift, isHandedOver, onHover, onDrop, onPress: product.onPress, editing };
  });
  const state = useRef({ timer: null as ReturnType<typeof setTimeout> | null, lifted: false });

  const cancelTimer = () => {
    if (state.current.timer) clearTimeout(state.current.timer);
    state.current.timer = null;
  };
  const liftNow = () => {
    cancelTimer();
    state.current.lifted = true;
    props.current.onLift();
  };

  // The handlers only read the refs when the product is touched, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      // Until it lifts, a scroll may take the touch over; once lifted, only the shelf may (it carries the drag on).
      onPanResponderTerminationRequest: () => !state.current.lifted || props.current.isHandedOver(),
      onPanResponderGrant: () => {
        state.current.lifted = false;
        cancelTimer();
        // In edit mode a product picks up after a short hold (a swipe still scrolls); otherwise
        // only after a long press.
        state.current.timer = setTimeout(liftNow, props.current.editing ? LIFT_IN_EDIT_MS : LIFT_AFTER_MS);
      },
      onPanResponderMove: (_e, g) => {
        if (state.current.lifted) props.current.onHover(g.dx, g.dy, g.moveY);
        else if (Math.abs(g.dx) > SLOP || Math.abs(g.dy) > SLOP) cancelTimer();
      },
      onPanResponderRelease: (_e, g) => {
        const wasEditing = props.current.editing;
        cancelTimer();
        if (state.current.lifted) {
          state.current.lifted = false;
          props.current.onDrop(true);
        } else if (!wasEditing && Math.abs(g.dx) <= SLOP && Math.abs(g.dy) <= SLOP) {
          props.current.onPress?.();
        }
      },
      onPanResponderTerminate: () => {
        cancelTimer();
        if (state.current.lifted) {
          state.current.lifted = false;
          // Handed to the shelf: the drag goes on there.
          if (!props.current.isHandedOver()) props.current.onDrop(false);
        }
      },
    }),
  );

  const actions = [
    ...(product.onPress && !editing ? [{ name: 'activate' as const }] : []),
    ...(index > 0 ? [{ name: 'moveEarlier', label: 'Move earlier' }] : []),
    ...(index < count - 1 ? [{ name: 'moveLater', label: 'Move later' }] : []),
    ...(onRemove ? [{ name: 'remove', label: 'Remove from routine' }] : []),
  ];
  const turn = wiggle.interpolate({
    inputRange: [-1, 1],
    outputRange: mirrored ? ['1.6deg', '-1.6deg'] : ['-1.6deg', '1.6deg'],
  });

  return (
    <View
      ref={self}
      onLayout={() => {
        const host = container.current;
        if (host) self.current?.measureLayout(host, (x, y, w, h) => onMeasure({ x, y, w, h }));
      }}
      accessible
      accessibilityRole="button"
      accessibilityLabel={product.note ? `${product.label}. Note: ${product.note}` : product.label}
      accessibilityHint={editing ? 'Drag to move it.' : 'Touch and hold to rearrange your routine.'}
      accessibilityActions={actions}
      onAccessibilityAction={(e) => {
        const name = e.nativeEvent.actionName;
        if (name === 'activate') product.onPress?.();
        if (name === 'moveEarlier') onStep(-1);
        if (name === 'moveLater') onStep(1);
        if (name === 'remove') onRemove?.();
      }}
      style={styles.cell}
      {...responder.panHandlers}
    >
      {product.tag && !placeholder ? <ShelfTagView tag={product.tag} /> : null}
      {placeholder ? (
        <View style={[styles.slot, { height: Math.round(photoHeight * 0.85), width: Math.min(56, Math.round(photoHeight * 0.6)) }]} />
      ) : (
        <Animated.View style={[styles.product, editing && { transform: [{ rotate: turn }] }]}>
          <Bottle uri={product.uri} own={product.own} category={product.category} name={product.name} sub={product.sub} photoHeight={photoHeight} />
          {editing && onRemove ? (
            <Pressable
              onPress={onRemove}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${product.label} from your routine`}
              hitSlop={11}
              style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
            >
              <Icon name="minus" size={12} strokeWidth={3} color={colors.ink} />
            </Pressable>
          ) : null}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shelves: { gap: space.sm },
  outOfSight: { opacity: 0 },
  copy: { position: 'absolute', top: 0, left: 0, right: 0 },
  cell: { alignSelf: 'stretch', flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  product: { alignItems: 'center', justifyContent: 'flex-end' },
  slot: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.ink, borderRadius: 10 },
  remove: {
    position: 'absolute',
    top: -9,
    left: -9,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.ledge,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.18)',
  },
  pressed: { opacity: 0.6 },
  lifted: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 10,
  },
  liftShadow: {
    position: 'absolute',
    bottom: -6,
    alignSelf: 'center',
    width: '70%',
    height: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.12)',
  },
});
