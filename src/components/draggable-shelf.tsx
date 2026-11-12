import * as Haptics from 'expo-haptics';
import { useLayoutEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';

import { moveId } from '@/domain/profile';
import { colors, space } from '@/theme/tokens';
import { Bottle, ledgesOf, ShelfLedge, ShelfTagView, type ShelfProduct } from './shelf';

/** How long to hold a product before it lifts off the glass. */
const LIFT_AFTER_MS = 280;
/** Moving further than this before it lifts means you meant to scroll or tap, not drag. */
const SLOP = 10;

type Rect = { x: number; y: number; w: number; h: number };
type Drag = { key: string; from: number; to: number; rects: Map<string, Rect>; photoHeight: number };
type Host = ComponentRef<typeof View>;

const buzz = () => {
  if (process.env.EXPO_OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

/**
 * A shelf you rearrange by hand: touch and hold a product until it lifts, drag it to
 * where it should stand, let go. The others make room as you move, a dashed outline
 * shows where it will land, and a light tick marks each new spot. A quick tap still
 * opens the product. Screen readers get Move earlier / Move later on every product.
 */
export function DraggableShelf({
  products,
  onMove,
  onDragChange,
}: {
  products: readonly ShelfProduct[];
  onMove: (from: number, to: number) => void;
  /** Lets the page stop scrolling while a product is held. */
  onDragChange?: (dragging: boolean) => void;
}) {
  const container = useRef<Host>(null);
  const rects = useRef(new Map<string, Rect>());
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [pan] = useState(() => new Animated.ValueXY());
  const keys = products.map((p) => p.key);
  const byKey = new Map(products.map((p) => [p.key, p]));

  const update = (next: Drag | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  const lift = (key: string, photoHeight: number) => {
    const from = keys.indexOf(key);
    if (from < 0) return;
    buzz();
    pan.setValue({ x: 0, y: 0 });
    onDragChange?.(true);
    // Drop targets are where products stood when you picked one up, so they don't shift under your finger.
    update({ key, from, to: from, rects: new Map(rects.current), photoHeight });
  };

  const hover = (dx: number, dy: number) => {
    const d = dragRef.current;
    const start = d?.rects.get(d.key);
    if (!d || !start) return;
    pan.setValue({ x: dx, y: dy });
    const px = start.x + start.w / 2 + dx;
    const py = start.y + start.h / 2 + dy;
    let best = d.to;
    let bestDist = Infinity;
    keys.forEach((k, i) => {
      const r = d.rects.get(k);
      if (!r) return;
      const dist = (r.x + r.w / 2 - px) ** 2 + (r.y + r.h / 2 - py) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    });
    if (best !== d.to) {
      buzz();
      update({ ...d, to: best });
    }
  };

  const drop = (commit: boolean) => {
    const d = dragRef.current;
    update(null);
    pan.setValue({ x: 0, y: 0 });
    onDragChange?.(false);
    if (d && commit && d.to !== d.from) onMove(d.from, d.to);
  };

  // While dragging, the shelf shows the order it would have if you let go now.
  const shown = drag ? moveId(keys, drag.from, drag.to) : keys;
  const preview = shown.flatMap((k) => {
    const p = byKey.get(k);
    if (!p) return [];
    return [drag?.key === k ? { ...p, note: null, tag: undefined } : p];
  });
  const lifted = drag ? byKey.get(drag.key) : undefined;
  const start = drag ? drag.rects.get(drag.key) : undefined;

  return (
    <View ref={container} style={styles.shelves}>
      {ledgesOf(preview).map((ledge, i) => (
        <ShelfLedge
          key={i}
          products={ledge}
          renderItem={(p, photoHeight) => (
            <DragCell
              product={p}
              index={keys.indexOf(p.key)}
              count={keys.length}
              photoHeight={photoHeight}
              placeholder={drag?.key === p.key}
              container={container}
              onMeasure={(r) => rects.current.set(p.key, r)}
              onLift={() => lift(p.key, photoHeight)}
              onHover={hover}
              onDrop={drop}
              onStep={(by) => {
                const from = keys.indexOf(p.key);
                const to = from + by;
                if (to >= 0 && to < keys.length) onMove(from, to);
              }}
            />
          )}
        />
      ))}
      {lifted && start && drag ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.lifted,
            { left: start.x, top: start.y, width: start.w, height: start.h },
            { transform: [{ translateX: pan.x }, { translateY: pan.y }, { rotate: '-6deg' }, { scale: 1.06 }] },
          ]}
        >
          <Bottle uri={lifted.uri} category={lifted.category} name={lifted.name} sub={lifted.sub} photoHeight={drag.photoHeight} />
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
  container,
  onMeasure,
  onLift,
  onHover,
  onDrop,
  onStep,
}: {
  product: ShelfProduct;
  index: number;
  count: number;
  photoHeight: number;
  placeholder: boolean;
  container: RefObject<Host | null>;
  onMeasure: (r: Rect) => void;
  onLift: () => void;
  onHover: (dx: number, dy: number) => void;
  onDrop: (commit: boolean) => void;
  onStep: (by: -1 | 1) => void;
}) {
  const self = useRef<Host>(null);
  // The responder lives for the cell's lifetime; it reads the latest props through a ref.
  const props = useRef({ onLift, onHover, onDrop, onPress: product.onPress });
  useLayoutEffect(() => {
    props.current = { onLift, onHover, onDrop, onPress: product.onPress };
  });
  const state = useRef({ timer: null as ReturnType<typeof setTimeout> | null, lifted: false });

  const cancelTimer = () => {
    if (state.current.timer) clearTimeout(state.current.timer);
    state.current.timer = null;
  };

  // The handlers only read the refs when the product is touched, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      // Until it lifts, a scroll may take the touch over; once lifted, the drag keeps it.
      onPanResponderTerminationRequest: () => !state.current.lifted,
      onPanResponderGrant: () => {
        state.current.lifted = false;
        cancelTimer();
        state.current.timer = setTimeout(() => {
          state.current.timer = null;
          state.current.lifted = true;
          props.current.onLift();
        }, LIFT_AFTER_MS);
      },
      onPanResponderMove: (_e, g) => {
        if (state.current.lifted) props.current.onHover(g.dx, g.dy);
        else if (Math.abs(g.dx) > SLOP || Math.abs(g.dy) > SLOP) cancelTimer();
      },
      onPanResponderRelease: (_e, g) => {
        cancelTimer();
        if (state.current.lifted) {
          state.current.lifted = false;
          props.current.onDrop(true);
        } else if (Math.abs(g.dx) <= SLOP && Math.abs(g.dy) <= SLOP) {
          props.current.onPress?.();
        }
      },
      onPanResponderTerminate: () => {
        cancelTimer();
        if (state.current.lifted) {
          state.current.lifted = false;
          props.current.onDrop(false);
        }
      },
    }),
  );

  const actions = [
    ...(product.onPress ? [{ name: 'activate' as const }] : []),
    ...(index > 0 ? [{ name: 'moveEarlier', label: 'Move earlier' }] : []),
    ...(index < count - 1 ? [{ name: 'moveLater', label: 'Move later' }] : []),
  ];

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
      accessibilityHint="Touch and hold, then drag to move it."
      accessibilityActions={actions}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate') product.onPress?.();
        if (e.nativeEvent.actionName === 'moveEarlier') onStep(-1);
        if (e.nativeEvent.actionName === 'moveLater') onStep(1);
      }}
      style={styles.cell}
      {...responder.panHandlers}
    >
      {product.tag && !placeholder ? <ShelfTagView tag={product.tag} /> : null}
      {placeholder ? (
        <View style={[styles.slot, { height: Math.round(photoHeight * 0.85), width: Math.min(56, Math.round(photoHeight * 0.6)) }]} />
      ) : (
        <Bottle uri={product.uri} category={product.category} name={product.name} sub={product.sub} photoHeight={photoHeight} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shelves: { gap: space.lg },
  cell: { alignSelf: 'stretch', flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  slot: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.ink, borderRadius: 10 },
  lifted: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'flex-end',
    zIndex: 10,
    boxShadow: '0 18px 30px rgba(0, 0, 0, 0.22)',
  },
});
