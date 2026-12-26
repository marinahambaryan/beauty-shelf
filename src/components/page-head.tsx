import { StyleSheet, View } from 'react-native';

import { goBack } from '@/lib/navigation';
import { colors, space, text } from '@/theme/tokens';
import { Text, TEXT_GROWS_LITTLE } from './text';
import { IconButton } from './ui';

/** The top of a page you open from My shelf or Profile (D127): Back, its name large, and + when things are added there. */
export function PageHead({ title, back, onAdd }: { title: string; back: '/' | '/profile'; onAdd?: () => void }) {
  return (
    <View style={styles.head}>
      <IconButton icon="back" tone="plain" onPress={() => goBack(back)} accessibilityLabel="Back" />
      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.title} accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      {onAdd ? <IconButton icon="plus" tone="ink" onPress={onAdd} accessibilityLabel="Add a product" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 48, marginLeft: -space.md },
  title: { ...text.tab, flex: 1, color: colors.ink },
});
