import { StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { colors, fonts } from '@/theme/tokens';
import { Text } from './text';

/** The envelope on the "check your email" screens, with a handwritten note beside it. */
export function Envelope({ note }: { note?: string }) {
  return (
    <View style={styles.wrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={64} height={52} viewBox="0 0 64 52">
        <Rect x={2} y={6} width={60} height={44} rx={6} fill={colors.tile} stroke={colors.ink} strokeWidth={2} />
        <Path d="M4 10l28 20 28-20" fill="none" stroke={colors.ink} strokeWidth={2} strokeLinejoin="round" />
      </Svg>
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, marginTop: 20 },
  // Caveat draws past its measured width: without the padding the last letter is cut off.
  note: { paddingRight: 8, fontFamily: fonts.hand, fontSize: 22, lineHeight: 24, color: colors.ink, transform: [{ rotate: '-4deg' }], marginTop: 2 },
});

