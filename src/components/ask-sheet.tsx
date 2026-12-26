import { useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { LibraryEntry } from '@/data/library';
import { colors, radius, space, stone, text } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { Bottle } from './shelf';
import { Sheet } from './sheet';
import { Text } from './text';
import { Button } from './ui';

export type AskChoice = {
  label: string;
  /** What it does, in a few words. With an icon it's a row; without, a button. */
  sub?: string;
  icon?: IconName;
  tone?: 'main' | 'plain' | 'danger';
  onPress: () => void;
};
export type Ask = {
  /** The product it's about, at the top. */
  entry?: LibraryEntry;
  /** Or a picture of what happened. */
  art?: ReactNode;
  title: string;
  body?: string;
  choices: readonly AskChoice[];
  /** The button that changes nothing. */
  cancel?: string;
  /** It closed without an answer. */
  onNone?: () => void;
};

/** The product a sheet is about: its picture, brand and shade, and name. */
export function SheetProduct({ entry: e }: { entry: LibraryEntry }) {
  return (
    <View style={styles.product} accessible accessibilityLabel={[e.brand, e.name, e.variant].filter(Boolean).join(', ')}>
      <View style={styles.thumb}>
        <Bottle uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} scale={0.6} photoHeight={60} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.brand} numberOfLines={1}>
          {[e.brand, e.variant].filter(Boolean).join(' · ')}
        </Text>
        <Text style={styles.name} numberOfLines={2}>
          {e.name}
        </Text>
      </View>
    </View>
  );
}

/** One question in a sheet, with its answers (D127): "Used up. Open your spare?" */
export function AskSheet({ ask, onClose }: { ask: Ask | null; onClose: () => void }) {
  const answered = useRef(false);
  return (
    <Sheet
      visible={ask !== null}
      onClose={() => {
        const none = answered.current ? undefined : ask?.onNone;
        answered.current = false;
        onClose();
        none?.();
      }}
    >
      {(close) => {
        if (!ask) return null;
        const answer = (run: () => void) => {
          answered.current = true;
          // After it has gone: the answer may open the next question in this same sheet.
          close(() => void setTimeout(run, 0));
        };
        const rows = ask.choices.filter((c) => c.icon);
        const buttons = ask.choices.filter((c) => !c.icon);
        return (
          <View>
            {ask.entry ? <SheetProduct entry={ask.entry} /> : null}
            {ask.art ? <View style={styles.art}>{ask.art}</View> : null}
            <Text style={[styles.title, ask.art ? styles.center : null]} accessibilityRole="header">
              {ask.title}
            </Text>
            {ask.body ? <Text style={[styles.body, ask.art ? styles.center : null]}>{ask.body}</Text> : null}
            {rows.length ? (
              <View style={styles.rows}>
                {rows.map((c) => {
                  const tone = c.tone === 'danger' ? colors.danger : colors.ink;
                  return (
                    <Pressable
                      key={c.label}
                      onPress={() => answer(c.onPress)}
                      accessibilityRole="button"
                      accessibilityLabel={[c.label, c.sub].filter(Boolean).join('. ')}
                      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                    >
                      <View style={styles.icon}>
                        <Icon name={c.icon!} size={20} color={tone} />
                      </View>
                      <View style={styles.flex}>
                        <Text style={[styles.rowTitle, { color: tone }]}>{c.label}</Text>
                        {c.sub ? <Text style={styles.rowSub}>{c.sub}</Text> : null}
                      </View>
                      <Icon name="chevronRight" size={16} strokeWidth={2} color={stone[500]} />
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            <View style={styles.buttons}>
              {buttons.map((c) => (
                <Button key={c.label} label={c.label} variant={c.tone === 'main' ? 'primary' : c.tone === 'danger' ? 'danger' : 'secondary'} onPress={() => answer(c.onPress)} />
              ))}
              <Button label={ask.cancel ?? 'Cancel'} variant={rows.length ? 'secondary' : 'plain'} onPress={() => close()} />
            </View>
          </View>
        );
      }}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  product: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  thumb: { width: 56, height: 72, borderRadius: radius.md, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  brand: { ...text.caption, color: colors.inkSoft },
  name: { ...text.strong, color: colors.ink },
  art: { alignItems: 'center', marginBottom: space.lg },
  title: { ...text.subheading, color: colors.ink },
  body: { ...text.bodySm, color: colors.inkSoft, marginTop: 2 },
  center: { textAlign: 'center' },
  rows: { marginTop: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.sm, borderBottomWidth: 1, borderColor: colors.rule },
  icon: { width: 40, height: 40, borderRadius: radius.full, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { ...text.strong, color: colors.ink },
  rowSub: { ...text.caption, color: colors.inkSoft },
  buttons: { marginTop: space.lg, gap: space.sm },
  pressed: { opacity: 0.55 },
});
