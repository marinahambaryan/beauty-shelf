import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { TopStrip } from '@/components/ui';
import { Text } from './text';
import { colors, fonts, space, text } from '@/theme/tokens';

/** Signed-out screens: the masthead and form in a readable column, an optional line pinned at the bottom. */
export function AuthFrame({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={process.env.EXPO_OS === 'web' ? undefined : 'padding'}>
      <ScrollView
        style={styles.flex}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl },
        ]}
      >
        <View style={styles.inner}>{children}</View>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </ScrollView>
      <TopStrip />
    </KeyboardAvoidingView>
  );
}

/**
 * The wordmark, then a 28 pt title and one line. Sign in and sign up open big (D80; canvas
 * "Sign in without the shelves", L3): "Beauty Shelf" large on two lines and one handwritten
 * note with an arrow down to the form. Other screens keep the small wordmark.
 */
export function AuthMasthead({
  title,
  body,
  note,
  art,
}: {
  title: string;
  body: ReactNode;
  /** The handwritten note under the big wordmark ("start here"); without it, the small wordmark. */
  note?: string;
  /** Something above the title (the envelope on Check your email). */
  art?: ReactNode;
}) {
  return (
    <View style={styles.masthead}>
      {note ? (
        <View style={styles.big}>
          <Text style={styles.bigWordmark} accessibilityRole="header" accessibilityLabel="Beauty Shelf">
            {'Beauty\nShelf'}
          </Text>
          <View style={styles.noteRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text style={styles.note}>{note}</Text>
            <Svg width={34} height={40} viewBox="0 0 34 40" fill="none">
              <Path d="M4 2c14 6 22 16 22 32M19 28l7 7 5-9" stroke={colors.ink} strokeWidth={1.6} strokeLinecap="round" />
            </Svg>
          </View>
        </View>
      ) : (
        <Text style={styles.wordmark} accessibilityRole="text">
          Beauty Shelf
        </Text>
      )}
      {art}
      <View style={styles.words}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.body}>{body}</Text>
      </View>
    </View>
  );
}

/** "New here? Create an account": the one line that switches between the two screens. */
export function AuthSwitch({ text, action, onPress }: { text?: string; action: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" style={({ pressed }) => [styles.switch, pressed && styles.pressed]}>
      <Text style={styles.switchText}>
        {text ? `${text} ` : ''}
        <Text style={styles.switchAction}>{action}</Text>
      </Text>
    </Pressable>
  );
}

/** iPhones open Mail with "message:"; elsewhere there's no single mail app to open. */
export const canOpenMail = process.env.EXPO_OS === 'ios';
export const openMail = () => Linking.openURL('message:').catch(() => undefined);

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.ground },
  content: { flexGrow: 1, paddingHorizontal: space.xl },
  inner: { width: '100%', maxWidth: 440, alignSelf: 'center', gap: space.lg },
  footer: { marginTop: 'auto', paddingTop: space.xl, alignItems: 'center' },
  masthead: { gap: space.lg, marginBottom: space.xs },
  wordmark: { fontFamily: fonts.extrabold, fontSize: 15, letterSpacing: -0.3, color: colors.ink },
  big: { paddingTop: space.xxxl, gap: space.sm },
  bigWordmark: { fontFamily: fonts.extrabold, fontSize: 52, lineHeight: 54, letterSpacing: -2, color: colors.ink },
  noteRow: { flexDirection: 'row', alignItems: 'flex-end', marginLeft: 120 },
  // Caveat draws past its measured width: without the padding the last letter is cut off.
  note: { paddingRight: 8, fontFamily: fonts.hand, fontSize: 26, lineHeight: 28, color: colors.ink, transform: [{ rotate: '-4deg' }] },
  words: { gap: 6, marginTop: space.sm },
  title: { ...text.tab, color: colors.ink },
  body: { ...text.body, color: colors.inkSoft },
  switch: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md },
  switchText: { ...text.body, color: colors.inkSoft, textAlign: 'center' },
  switchAction: { fontFamily: fonts.semibold, color: colors.ink, textDecorationLine: 'underline' },
  pressed: { opacity: 0.5 },
});
