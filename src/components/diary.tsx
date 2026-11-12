import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { DiaryGroup, ProductEventType } from '@/domain/events';
import { colors, fonts, space } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { openItem } from './ProductRow';

const ICON: Record<ProductEventType, IconName> = {
  added: 'plus',
  finished: 'jar',
  repurchased: 'repeat',
  purchased: 'check',
  opened: 'clock',
  status_changed: 'chevronRight',
};

/** The diary on Home: everything you did, newest first, under Today, Yesterday, This week and Earlier. */
export function Diary({ groups }: { groups: DiaryGroup[] }) {
  if (!groups.length) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Nothing here yet</Text>
        <Text style={styles.emptyBody}>When you add, open or use up a product, it’s written down here.</Text>
      </View>
    );
  }
  return (
    <View style={styles.groups}>
      {groups.map((g) => (
        <View key={g.key}>
          <Text style={styles.groupTitle} accessibilityRole="header">
            {g.title.toUpperCase()}
          </Text>
          {g.entries.map((e) => (
            <Pressable
              key={e.id}
              onPress={() => openItem(e.libraryItemId)}
              accessibilityRole="button"
              accessibilityLabel={e.label}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.icon}>
                <Icon name={ICON[e.type]} size={16} strokeWidth={1.9} />
              </View>
              <Text style={styles.text} numberOfLines={2}>
                {e.before}
                <Text style={styles.product}>{e.product}</Text>
                {e.after}
              </Text>
              <Text style={styles.time}>{e.time}</Text>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { gap: space.lg, marginTop: -space.xs },
  groupTitle: { fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1, color: '#626262', marginBottom: 2 },
  row: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderBottomWidth: 1,
    borderColor: '#F0F0EE',
    paddingVertical: space.sm,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 19, color: colors.ink },
  product: { fontFamily: fonts.semibold },
  time: { fontFamily: fonts.regular, fontSize: 12, color: '#626262' },
  empty: { gap: space.sm, paddingTop: space.lg },
  emptyTitle: { fontFamily: fonts.semibold, fontSize: 18, color: colors.ink },
  emptyBody: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.inkSoft },
  pressed: { opacity: 0.5 },
});
