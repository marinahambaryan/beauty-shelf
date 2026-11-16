import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOnline } from '@/lib/connectivity';
import { useTabBarHidden } from '@/lib/tab-bar';
import { colors, fonts, space, stone } from '@/theme/tokens';
import { Icon, type IconName } from './icons';

/**
 * The floating tab bar: a white pill of three icons — Home (your routine, drawn as a
 * shelf), Search, Profile — centered above the bottom edge with a soft shadow. The
 * current tab sits in a black circle, so it's clear at a glance.
 */
export default function AppTabs() {
  const insets = useSafeAreaInsets();
  const online = useOnline();
  // Home hides the bar while its Have tray is open (D41).
  const hidden = useTabBarHidden();
  const bottom = Math.max(insets.bottom, space.lg) + space.sm;
  return (
    <Tabs style={styles.root}>
      <TabSlot />
      {online || hidden ? null : (
        // Sits just above the tab bar on every tab while there's no connection (D39).
        <View style={[styles.offline, { bottom: bottom + 64 }]} pointerEvents="none" accessibilityLiveRegion="polite">
          <View style={styles.offlineDot} />
          <Text style={styles.offlineLabel} accessibilityLabel="You’re offline. Showing what’s saved on this phone. Changes can’t be saved.">
            Offline · showing what’s saved
          </Text>
        </View>
      )}
      {/* TabList must stay a direct child of Tabs: that is where the router finds the tabs. */}
      <TabList style={[styles.bar, { bottom }, hidden && styles.hidden]}>
        <TabTrigger name="(home)" href="/(tabs)/(home)" asChild>
          <TabButton icon="shelf" label="Home" />
        </TabTrigger>
        <TabTrigger name="search" href="/(tabs)/search" asChild>
          <TabButton icon="search" label="Search" />
        </TabTrigger>
        <TabTrigger name="profile" href="/(tabs)/profile" asChild>
          <TabButton icon="profile" label="Profile" />
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

function TabButton({ icon, label, isFocused, ref, ...props }: TabTriggerSlotProps & { icon: IconName; label: string }) {
  return (
    <Pressable
      {...props}
      ref={ref as never}
      style={({ pressed }) => [styles.tab, isFocused && styles.tabOn, pressed && styles.pressed]}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: isFocused }}
    >
      <Icon name={icon} size={22} strokeWidth={isFocused ? 2 : 1.8} color={isFocused ? colors.ground : colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ground },
  bar: {
    position: 'absolute',
    left: '50%',
    transform: [{ translateX: '-50%' }],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 32,
    backgroundColor: colors.ground,
    boxShadow: '0 6px 24px rgba(0, 0, 0, 0.14), 0 1px 3px rgba(0, 0, 0, 0.08)',
  },
  hidden: { display: 'none' },
  tab: { width: 56, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.ink },
  pressed: { opacity: 0.5 },
  offline: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 30,
    paddingHorizontal: 14,
    borderRadius: 15,
    backgroundColor: colors.ink,
  },
  offlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: stone[500] },
  offlineLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.ground },
});
