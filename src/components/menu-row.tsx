import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, space, stone, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { Text } from './text';

/** One line of a menu in a sheet (Profile's ☰, a product's ⋯): icon, name, and what it does. */
export function MenuRow({
  icon,
  title,
  sub,
  onPress,
  last = false,
  danger = false,
}: {
  icon: IconName;
  title: string;
  sub: string;
  onPress: () => void;
  last?: boolean;
  /** Red, for removing. */
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, sub].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, !last && styles.rule, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Icon name={icon} size={20} color={danger ? colors.danger : colors.ink} />
      </View>
      <View style={styles.flex}>
        <Text style={[styles.title, danger && styles.danger]}>{title}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      <Icon name="chevronRight" size={16} strokeWidth={2} color={stone[500]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.sm },
  rule: { borderBottomWidth: 1, borderColor: colors.rule },
  icon: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  title: { ...text.strong, color: colors.ink },
  danger: { color: colors.danger },
  sub: { ...text.caption, color: colors.inkSoft },
  pressed: { opacity: 0.55 },
});
