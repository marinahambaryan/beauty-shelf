import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, View } from 'react-native';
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
  onClose,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  children: (close: (after?: () => void) => void) => ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  // A field in a sheet keeps the sheet above the keyboard.
  const keyboard = useKeyboardHeight();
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
        {children(close)}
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
  grip: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: stone[300],
    marginBottom: space.sm,
  },
});
