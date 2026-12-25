import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useReportProduct } from '@/data/mutations';
import type { ReportReason } from '@/data/submissions';
import { toAppError } from '@/lib/errors';
import { colors, space, text } from '@/theme/tokens';
import { MenuRow } from './menu-row';
import { Sheet } from './sheet';
import { Button, Notice } from './ui';
import { Text } from './text';

const REASONS: readonly { value: ReportReason; title: string; sub: string }[] = [
  { value: 'wrong_photo', title: 'Wrong photo', sub: 'It shows a different product or shade' },
  { value: 'wrong_details', title: 'Wrong details', sub: 'The brand, name or category is off' },
  { value: 'duplicate', title: 'Listed twice', sub: 'The same product is here more than once' },
  { value: 'other', title: 'Something else', sub: 'We’ll check the whole product' },
];

/** The line in a product's ⋯ menu that opens the sheet below. */
export function ReportRow({ onPress, last = false }: { onPress: () => void; last?: boolean }) {
  return <MenuRow icon="flag" title="Report a problem" sub="Wrong photo, wrong details or listed twice" onPress={onPress} last={last} />;
}

/** "What's wrong?" (D123): something is off with a catalogue product. Pick one reason and send it to the admins. */
export function ReportSheet({ visible, onClose, productId, productName }: { visible: boolean; onClose: () => void; productId: string; productName: string }) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      {(close) => <ReportForm productId={productId} productName={productName} onSent={() => close()} />}
    </Sheet>
  );
}

/** Its own component, so each opening starts with nothing picked, and a report that fails after it's closed is still said. */
function ReportForm({ productId, productName, onSent }: { productId: string; productName: string; onSent: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const report = useReportProduct();
  return (
    <View style={styles.body}>
      <View>
        <Text style={styles.title} accessibilityRole="header">
          What’s wrong?
        </Text>
        <Text style={styles.sub}>We’ll check it and fix it for everyone.</Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="What’s wrong?">
        {REASONS.map((r, i) => {
          const selected = r.value === reason;
          return (
            <Pressable
              key={r.value}
              onPress={() => setReason(r.value)}
              disabled={report.isPending}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: report.isPending }}
              accessibilityLabel={`${r.title}, ${r.sub}`}
              style={({ pressed }) => [styles.row, i < REASONS.length - 1 && styles.rule, pressed && styles.pressed]}
            >
              <View style={styles.flex}>
                <Text style={styles.reason}>{r.title}</Text>
                <Text style={styles.sub}>{r.sub}</Text>
              </View>
              <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
            </Pressable>
          );
        })}
      </View>
      {report.isError ? <Notice>{toAppError(report.error).message}</Notice> : null}
      <Button
        label="Send report"
        onPress={() => reason && report.mutate({ productId, name: productName, reason }, { onSuccess: onSent })}
        disabled={!reason}
        loading={report.isPending}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
  flex: { flex: 1 },
  title: { ...text.subheading, color: colors.ink },
  sub: { ...text.caption, color: colors.inkSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 64, paddingVertical: space.sm },
  rule: { borderBottomWidth: 1, borderColor: colors.rule },
  reason: { ...text.strong, color: colors.ink },
  // The same round choice as a shade or size on a product you don't have yet.
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.fieldBorder, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.ink, borderWidth: 2 },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink },
  pressed: { opacity: 0.55 },
});
