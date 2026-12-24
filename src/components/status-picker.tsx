import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions, type HostInstance } from 'react-native';

import type { OwnershipStatus } from '@/domain/library';
import { colors, fonts, radius, space, text, touchTarget } from '@/theme/tokens';
import { Icon, STATUS_ICON } from './icons';
import { Text } from './text';

/** The choices in the order people think of them: own it, want it, finished it. */
const CHOICES: { value: OwnershipStatus; label: string; where: string }[] = [
  { value: 'owned', label: 'I have it', where: 'It goes in Have' },
  { value: 'wishlist', label: 'I want it', where: 'It goes in Want' },
  { value: 'finished', label: 'I finished it', where: 'It goes in Empties' },
];

const MENU_WIDTH = 280;

/**
 * "Adding something  [I have it ▾]": where a new product goes, as a sentence at the top of
 * Add it yourself (D54). The pill opens a small dropdown under it, aligned to its right edge.
 */
export function StatusPicker({ value, onChange }: { value: OwnershipStatus; onChange: (v: OwnershipStatus) => void }) {
  const pill = useRef<HostInstance>(null);
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(null);
  const { width } = useWindowDimensions();
  const current = CHOICES.find((c) => c.value === value) ?? CHOICES[0]!;

  const open = () =>
    pill.current?.measureInWindow((x: number, y: number, w: number, h: number) => setAnchor({ top: y + h + space.sm, right: Math.max(space.md, width - (x + w)) }));
  const close = () => setAnchor(null);

  return (
    <View style={styles.row}>
      <Text style={styles.lead}>Adding something</Text>
      <Pressable
        ref={pill}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${current.label}. ${current.where}.`}
        accessibilityHint="Changes where it goes"
        accessibilityState={{ expanded: anchor !== null }}
        style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      >
        <Icon name={STATUS_ICON[current.value]} size={18} color={colors.ground} strokeWidth={2} />
        <Text style={styles.pillLabel}>{current.label}</Text>
        <View style={anchor ? styles.flipped : null}>
          <Icon name="chevronDown" size={16} color={colors.ground} strokeWidth={2.4} />
        </View>
      </Pressable>

      <Modal visible={anchor !== null} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" accessibilityRole="button" />
        {anchor ? (
          <View style={[styles.menu, { top: anchor.top, right: anchor.right }]} accessibilityRole="menu">
            {CHOICES.map((c) => {
              const on = c.value === value;
              return (
                <Pressable
                  key={c.value}
                  onPress={() => {
                    onChange(c.value);
                    close();
                  }}
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${c.label}. ${c.where}.`}
                  style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
                >
                  <View style={styles.itemIcon}>
                    <Icon name={STATUS_ICON[c.value]} size={20} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.itemLabel}>{c.label}</Text>
                    <Text style={styles.itemWhere}>{c.where}</Text>
                  </View>
                  {on ? <Icon name="check" size={18} strokeWidth={2.6} /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  lead: { ...text.body, color: colors.inkSoft, flex: 1 },
  pill: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.md + 2,
    paddingRight: space.lg,
    borderRadius: radius.full,
    backgroundColor: colors.ink,
  },
  pillLabel: { fontFamily: fonts.semibold, fontSize: 17, color: colors.ground },
  flipped: { transform: [{ rotate: '180deg' }] },
  pressed: { opacity: 0.7 },
  menu: {
    position: 'absolute',
    width: MENU_WIDTH,
    padding: space.xs + 2,
    borderRadius: radius.lg + 4,
    backgroundColor: colors.ground,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.18), 0 0 0 1px rgba(0, 0, 0, 0.04)',
  },
  item: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md + 2,
    paddingVertical: space.sm - 2,
    borderRadius: radius.lg,
  },
  itemPressed: { backgroundColor: colors.wash },
  itemIcon: { width: 36, height: 36, borderRadius: radius.full, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  itemLabel: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  itemWhere: { ...text.caption, color: colors.inkSoft },
});
