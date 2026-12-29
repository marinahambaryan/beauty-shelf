import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { colors, radius, space, text } from '@/theme/tokens';
import { Text } from './text';

/** Over the page while something it asked for takes a few seconds: what's happening, and no taps until it's done. */
export function BusyOver({ label }: { label: string }) {
  return (
    <View style={styles.over} accessibilityLiveRegion="polite" accessibilityViewIsModal>
      <View style={styles.box} accessible accessibilityLabel={label}>
        <ActivityIndicator color={colors.ink} />
        <Text style={styles.label}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  over: { ...StyleSheet.absoluteFill, zIndex: 10, backgroundColor: 'rgba(255, 255, 255, 0.72)', alignItems: 'center', justifyContent: 'center' },
  box: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.ground, boxShadow: '0 6px 24px rgba(0, 0, 0, 0.14)' },
  label: { ...text.label, color: colors.ink },
});
