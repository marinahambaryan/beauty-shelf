import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useReportProduct, useReportReview } from '@/data/mutations';
import type { ReviewReportReason } from '@/data/reviews';
import type { ReportReason } from '@/data/submissions';
import { toAppError } from '@/lib/errors';
import { colors, space, text } from '@/theme/tokens';
import { MenuRow } from './menu-row';
import { Sheet } from './sheet';
import { Button, Notice } from './ui';
import { Text } from './text';

type Reason<R> = { value: R; title: string; sub: string };
const REASONS: readonly Reason<ReportReason>[] = [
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
      {(close) => <ProductForm productId={productId} productName={productName} onSent={() => close()} />}
    </Sheet>
  );
}

/** Its own component, so each opening starts fresh, and a report that fails after it's closed is still said. */
function ProductForm({ productId, productName, onSent }: { productId: string; productName: string; onSent: () => void }) {
  const report = useReportProduct();
  return (
    <ReportForm
      title="What’s wrong?"
      sub="We’ll check it and fix it for everyone."
      reasons={REASONS}
      onSend={(reason) => report.mutate({ productId, name: productName, reason }, { onSuccess: onSent })}
      sending={report.isPending}
      error={report.error}
    />
  );
}

const REVIEW_REASONS: readonly Reason<ReviewReportReason>[] = [
  { value: 'offensive', title: 'Rude or hurtful', sub: 'Insults, threats or hate' },
  { value: 'spam', title: 'Spam or an ad', sub: 'It sells something, or repeats itself' },
  { value: 'not_about_it', title: 'Not about this product', sub: 'It’s about something else' },
  { value: 'other', title: 'Something else', sub: 'We’ll read the whole review' },
];

/** The same for someone else's review (D129). Whoever wrote it isn't told. */
export function ReportReviewSheet({ visible, onClose, reviewId }: { visible: boolean; onClose: () => void; reviewId: string }) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      {(close) => <ReviewForm reviewId={reviewId} onSent={() => close()} />}
    </Sheet>
  );
}

function ReviewForm({ reviewId, onSent }: { reviewId: string; onSent: () => void }) {
  const report = useReportReview();
  return (
    <ReportForm
      title="Report this review"
      sub="We’ll read it and decide. They won’t know it was you."
      reasons={REVIEW_REASONS}
      onSend={(reason) => report.mutate({ reviewId, name: 'Your report', reason }, { onSuccess: onSent })}
      sending={report.isPending}
      error={report.error}
    />
  );
}

function ReportForm<R extends string>({
  title,
  sub,
  reasons,
  onSend,
  sending,
  error,
}: {
  title: string;
  sub: string;
  reasons: readonly Reason<R>[];
  onSend: (reason: R) => void;
  sending: boolean;
  error: unknown;
}) {
  const [reason, setReason] = useState<R | null>(null);
  return (
    <View style={styles.body}>
      <View>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.sub}>{sub}</Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={title}>
        {reasons.map((r, i) => {
          const selected = r.value === reason;
          return (
            <Pressable
              key={r.value}
              onPress={() => setReason(r.value)}
              disabled={sending}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: sending }}
              accessibilityLabel={`${r.title}, ${r.sub}`}
              style={({ pressed }) => [styles.row, i < reasons.length - 1 && styles.rule, pressed && styles.pressed]}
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
      {error ? <Notice>{toAppError(error).message}</Notice> : null}
      <Button label="Send report" onPress={() => reason && onSend(reason)} disabled={!reason} loading={sending} />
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
