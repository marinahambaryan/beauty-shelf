import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, space, stone, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { Sheet } from './sheet';
import { Text } from './text';

/**
 * Profile's one menu (D61): Diary, Archived and Settings in a sheet, instead of separate icons in
 * the header. The Diary row says how much is new since you last opened it.
 */
export function ProfileMenu({
  visible,
  onClose,
  diaryNew,
  archivedCount,
}: {
  visible: boolean;
  onClose: () => void;
  /** Events since you last opened the Diary; null when you never have (shows "New"). */
  diaryNew: number | null;
  archivedCount: number;
}) {
  const badge = diaryNew === null ? 'New' : diaryNew > 0 ? `${diaryNew} new` : null;
  return (
    <Sheet visible={visible} onClose={onClose}>
      {(close) => {
        // The sheet slides away first, then the page opens.
        const go = (href: Href) => close(() => router.push(href));
        return (
          <>
            <Row icon="clock" title="Diary" sub="Everything you did, newest first" badge={badge} onPress={() => go('/diary')} />
            <Row
              icon="archive"
              title="Archived"
              sub={archivedCount ? `${archivedCount} ${archivedCount === 1 ? 'product' : 'products'}` : 'Nothing archived'}
              onPress={() => go('/archived')}
            />
            <Row icon="sliders" title="Settings" sub="Your account and the app" onPress={() => go('/settings')} last />
          </>
        );
      }}
    </Sheet>
  );
}

function Row({
  icon,
  title,
  sub,
  badge = null,
  onPress,
  last = false,
}: {
  icon: IconName;
  title: string;
  sub: string;
  badge?: string | null;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, badge, sub].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, !last && styles.rule, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Icon name={icon} size={20} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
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
  sub: { ...text.caption, color: colors.inkSoft },
  badge: { paddingHorizontal: space.sm + 1, paddingVertical: 3, borderRadius: radius.full, backgroundColor: colors.ink },
  badgeText: { ...text.caption, fontWeight: '600', color: colors.ground },
  pressed: { opacity: 0.55 },
});
