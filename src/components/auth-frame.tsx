import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, space, text } from '@/theme/tokens';
import { EmptyShelf } from './empty-shelf';

/** Signed-out screens: the masthead and form in a readable column, an optional line pinned at the bottom. */
export function AuthFrame({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}>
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
    </KeyboardAvoidingView>
  );
}

/** The small wordmark, a little shelf with a handwritten note, then a 28 pt title and one line. */
export function AuthMasthead({
  title,
  body,
  shelf,
  note,
  art,
}: {
  title: string;
  body: ReactNode;
  shelf?: Parameters<typeof EmptyShelf>[0]['ledges'];
  note?: string;
  /** Something other than a shelf above the title (the envelope on Check your email). */
  art?: ReactNode;
}) {
  return (
    <View style={styles.masthead}>
      <Text style={styles.wordmark} accessibilityRole="text">
        Beauty Shelf
      </Text>
      {shelf ? <EmptyShelf ledges={shelf} note={note} filled /> : null}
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
  words: { gap: 6, marginTop: space.sm },
  title: { ...text.tab, color: colors.ink },
  body: { ...text.body, color: colors.inkSoft },
  switch: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.md },
  switchText: { ...text.body, color: colors.inkSoft, textAlign: 'center' },
  switchAction: { fontFamily: fonts.semibold, color: colors.ink, textDecorationLine: 'underline' },
  pressed: { opacity: 0.5 },
});
