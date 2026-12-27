import { useEffect } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';

import type { ToastButton } from '@/lib/toast';
import type { ToastPlace } from '@/lib/toast-place';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';
import { colors, fonts, space, text } from '@/theme/tokens';
import { Text } from './text';

/** Room for the search bar or the Save bar that sits on the keyboard. */
const BAR = 72;

/**
 * A short message at the bottom of the screen after a quick change (D110): what happened,
 * Undo, and up to two follow-ups ("Buy again", "I have another one"). It goes by itself after
 * a while, and is read out to screen readers when it appears.
 */
export function ActionToast({
  message,
  undo,
  buttons = [],
  busy = false,
  onDismiss,
  seconds = 8,
  place = null,
}: {
  message: string;
  undo?: () => void;
  buttons?: readonly ToastButton[];
  busy?: boolean;
  onDismiss: () => void;
  seconds?: number;
  /** Where the page wants it; it has counted the keyboard in already. */
  place?: ToastPlace | null;
}) {
  const keyboard = useKeyboardHeight();
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  useEffect(() => {
    if (busy) return;
    const t = setTimeout(onDismiss, seconds * 1000);
    return () => clearTimeout(t);
  }, [message, busy, seconds, onDismiss]);

  return (
    <View style={[styles.wrap, place ? { bottom: undefined, ...place } : keyboard ? { bottom: keyboard + BAR } : null]} pointerEvents="box-none">
      <View style={styles.toast} accessibilityLiveRegion="polite">
        <View style={styles.top}>
          <Text style={[styles.message, !undo && styles.alone]} numberOfLines={4}>
            {message}
          </Text>
          {undo ? (
            <Pressable onPress={undo} disabled={busy} accessibilityRole="button" style={({ pressed }) => [styles.undo, (pressed || busy) && styles.pressed]}>
              <Text style={styles.undoLabel}>Undo</Text>
            </Pressable>
          ) : null}
        </View>
        {buttons.length ? (
          <View style={styles.buttons}>
            {buttons.map((b) => (
              <Pressable
                key={b.label}
                onPress={b.onPress}
                disabled={busy}
                accessibilityRole="button"
                style={({ pressed }) => [styles.button, (pressed || busy) && styles.pressed]}
              >
                <Text style={styles.buttonLabel}>{b.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Above the floating tab bar and the + button.
  wrap: { position: 'absolute', left: space.xl, right: space.xl, bottom: 112, zIndex: 20 },
  // The white edge keeps it apart from Home's black reminder cards; on the page it doesn't show.
  toast: { borderRadius: 16, borderWidth: 2, borderColor: colors.ground, backgroundColor: colors.ink, paddingVertical: space.sm, paddingLeft: space.lg, paddingRight: space.xs, gap: space.xs },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36 },
  message: { ...text.bodySm, flex: 1, color: colors.ground },
  // Undo brings its own space on the right.
  alone: { paddingRight: space.md },
  undo: { height: 44, paddingHorizontal: space.md, justifyContent: 'center' },
  undoLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ground, textDecorationLine: 'underline' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingBottom: space.xs, paddingRight: space.sm },
  button: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: colors.ground, justifyContent: 'center' },
  buttonLabel: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  pressed: { opacity: 0.6 },
});
