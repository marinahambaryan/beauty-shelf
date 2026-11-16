import { StyleSheet, Text, View } from 'react-native';

import { useSubmission } from '@/data/queries';
import { colors, fonts } from '@/theme/tokens';

/**
 * A product added from a link stands as a drawing until the catalogue has its photo (D38).
 * The chip says so, and says "In review" while a suggestion is waiting.
 */
export function PhotoSoon({ personalProductId }: { personalProductId: string }) {
  const submission = useSubmission(personalProductId);
  const pending = submission.data?.status === 'pending';
  const label = pending ? 'Photo coming soon · In review' : 'Photo coming soon';
  return (
    <View style={styles.chip} accessibilityRole="text" accessibilityLabel={label}>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    height: 28,
    borderRadius: 999,
    backgroundColor: colors.ground,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  label: { fontFamily: fonts.medium, fontSize: 12, color: colors.ink },
});
