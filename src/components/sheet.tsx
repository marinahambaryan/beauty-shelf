import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, PanResponder, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReduceMotion } from '@/lib/reduce-motion';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';
import { colors, space, stone } from '@/theme/tokens';

/** Pulled down this far, or flicked this fast, the sheet closes when you let go. */
const PULL_TO_CLOSE = 90;
const FLICK = 0.6;

/**
 * A bottom sheet (D62): the dim background fades in while only the sheet slides up, and both go
 * away together when it closes. A plain sliding Modal moved the dim background up with the sheet.
 * `children` gets `close(after?)`, which plays the closing motion first, then calls `onClose`
 * and `after` (for example, to open another page). With Reduce Motion it appears at once.
 * Pull it down by the handle, or anywhere when all of it fits, to close it.
 */
export function Sheet({
  visible,
  onClosing,
  onClose,
  children,
}: {
  visible: boolean;
  /** As soon as it starts to close, before the motion; `onClose` comes after it. */
  onClosing?: () => void;
  onClose: () => void;
  children: (close: (after?: () => void) => void) => ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reduce = useReduceMotion();
  // A field in a sheet keeps the sheet above the keyboard.
  const keyboard = useKeyboardHeight();
  // Fields sit at the end, by their button: a tall sheet scrolls there when the keyboard opens.
  const scroller = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (!keyboard) return;
    const timer = setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(timer);
  }, [keyboard]);
  const [progress] = useState(() => new Animated.Value(0));
  const [height, setHeight] = useState(480);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: reduce ? 0 : 280,
      easing: Easing.bezier(0.2, 0.8, 0.2, 1),
      useNativeDriver: true,
    }).start();
  }, [visible, progress, reduce]);

  const close = (after?: () => void) => {
    if (leaving) return;
    setLeaving(true);
    onClosing?.();
    Animated.timing(progress, {
      toValue: 0,
      duration: reduce ? 0 : 200,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      setLeaving(false);
      onClose();
      after?.();
    });
  };

  // Pulling it down. When its content scrolls, only the handle pulls: the rest is for scrolling.
  // Scrolling is off while everything fits, or it would swallow the pull.
  const [view, setView] = useState(0);
  const [content, setContent] = useState(0);
  const fits = content <= view + 1;
  const settleBack = () =>
    Animated.timing(progress, { toValue: 1, duration: reduce ? 0 : 160, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  const pull = useRef({ close, settleBack, height, leaving, fits });
  useLayoutEffect(() => {
    pull.current = { close, settleBack, height, leaving, fits };
  });
  // The handlers only read the refs while a finger moves, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [responders] = useState(() => {
    const make = (starts: () => boolean) =>
      PanResponder.create({
        // On plain text or space nothing else takes the touch, and a move alone doesn't reach here.
        onStartShouldSetPanResponder: () => starts() && !pull.current.leaving,
        onMoveShouldSetPanResponder: (_e, g) => starts() && !pull.current.leaving && g.dy > 8 && g.dy > Math.abs(g.dx) * 1.5,
        onPanResponderMove: (_e, g) => {
          if (!pull.current.leaving) progress.setValue(1 - Math.min(1, Math.max(0, g.dy) / Math.max(1, pull.current.height)));
        },
        onPanResponderRelease: (_e, g) => (g.dy > PULL_TO_CLOSE || (g.dy > 0 && g.vy > FLICK) ? pull.current.close() : pull.current.settleBack()),
        onPanResponderTerminate: () => pull.current.settleBack(),
      });
    return { handle: make(() => true), sheet: make(() => pull.current.fits) };
  });

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={() => close()} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: progress }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityLabel="Close" accessibilityRole="button" />
      </Animated.View>
      <Animated.View
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
        style={[
          styles.sheet,
          keyboard ? { bottom: keyboard, paddingBottom: space.lg } : { paddingBottom: insets.bottom + space.lg },
          // Never taller than the screen (or what the keyboard leaves of it): the content scrolls instead.
          { maxHeight: windowHeight - insets.top - space.lg - keyboard },
          {
            transform: [
              {
                translateY: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [height, 0],
                }),
              },
            ],
          },
        ]}
        accessibilityViewIsModal
        onAccessibilityEscape={() => close()}
        {...responders.sheet.panHandlers}
      >
        <View style={styles.handle} {...responders.handle.panHandlers}>
          <View style={styles.grip} />
        </View>
        <ScrollView
          ref={scroller}
          style={styles.content}
          bounces={false}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEnabled={!fits}
          onLayout={(e) => setView(e.nativeEvent.layout.height)}
          onContentSizeChange={(_w, h) => setContent(h)}
        >
          {children(close)}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(17, 17, 17, 0.28)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.ground,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: space.xl,
    boxShadow: '0 -10px 30px rgba(0, 0, 0, 0.12)',
  },
  // Only as tall as what's in it, and it shrinks before the sheet leaves the screen.
  content: { flexGrow: 0, flexShrink: 1 },
  // The whole strip at the top pulls, not just the small bar.
  handle: { marginHorizontal: -space.xl, paddingTop: 10, paddingBottom: space.sm },
  grip: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: stone[300],
  },
});
