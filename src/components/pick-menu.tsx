import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, fonts, radius, space, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { Sheet } from './sheet';
import { Text, TEXT_GROWS_LITTLE } from './text';

/** "Expiring soon ⌄": the current choice as a button, the others in a sheet. */
export function PickMenu<T extends string>({
  title,
  icon,
  options,
  value,
  onChange,
}: {
  /** What it chooses: "Sort by". */
  title: string;
  icon?: IconName;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label ?? '';
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${current}`}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        {icon ? <Icon name={icon} size={16} strokeWidth={1.75} /> : null}
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.current}>
          {current}
        </Text>
        <Icon name="chevronDown" size={14} strokeWidth={2} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)}>
        {(close) => (
          <View accessibilityRole="radiogroup" accessibilityLabel={title}>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            {options.map((o) => {
              const on = o.value === value;
              return (
                <Pressable
                  key={o.value}
                  onPress={() => close(() => onChange(o.value))}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  style={({ pressed }) => [styles.option, on && styles.optionOn, pressed && styles.pressed]}
                >
                  <Text style={[styles.label, on && styles.labelOn]}>{o.label}</Text>
                  {on ? <Icon name="check" size={18} strokeWidth={2.2} /> : null}
                </Pressable>
              );
            })}
          </View>
        )}
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  current: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  title: { ...text.subheading, color: colors.ink, marginBottom: space.sm },
  option: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, borderRadius: radius.md },
  optionOn: { backgroundColor: colors.tile },
  label: { ...text.body, color: colors.ink },
  labelOn: { fontFamily: fonts.semibold },
  pressed: { opacity: 0.55 },
});
