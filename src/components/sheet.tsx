import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReduceMotion } from '@/lib/reduce-motion';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';
import { colors, space, stone } from '@/theme/tokens';

/**
 * A bottom sheet (D62): the dim background fades in while only the sheet slides up, and both go
 * away together when it closes. A plain sliding Modal moved the dim background up with the sheet.
 * `children` gets `close(after?)`, which plays the closing motion first, then calls `onClose`
 * and `after` (for example, to open another page). With Reduce Motion it appears at once.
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
      >
        <View style={styles.grip} />
        <ScrollView ref={scroller} style={styles.content} bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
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
    paddingTop: 10,
    paddingHorizontal: space.xl,
    boxShadow: '0 -10px 30px rgba(0, 0, 0, 0.12)',
  },
  // Only as tall as what's in it, and it shrinks before the sheet leaves the screen.
  content: { flexGrow: 0, flexShrink: 1 },
  grip: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: stone[300],
    marginBottom: space.sm,
  },
});
