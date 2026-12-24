import { StyleSheet } from 'react-native';

import { env } from '@/lib/env';
import { colors, text } from '@/theme/tokens';
import { Text } from './text';

/**
 * Which Supabase this copy of the app talks to, for testing: "your Mac" or "hosted". Only in
 * development builds (__DEV__); release builds never show it.
 */
export function BackendTag() {
  if (!__DEV__ || 'missing' in env) return null;
  const url = env.supabaseUrl;
  const local = /^https?:\/\/(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[^/]*\.local\b)/.test(url);
  const host = url.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return (
    <Text style={styles.tag} accessibilityRole="text">
      {local ? `Test build · connected to your Mac (${host})` : `Test build · connected to hosted (${host.split('.')[0]})`}
    </Text>
  );
}

const styles = StyleSheet.create({
  tag: { ...text.caption, color: colors.inkMuted, textAlign: 'center', marginTop: 8 },
});
