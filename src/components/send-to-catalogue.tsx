import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { AppText, Button, Notice, Section } from '@/components/ui';
import { Text } from './text';
import { useSendToCatalogue } from '@/data/mutations';
import { useSubmission } from '@/data/queries';
import { canSend, catalogueStatusLabel } from '@/domain/submissions';
import { toAppError } from '@/lib/errors';
import { colors, radius, space, stone, text } from '@/theme/tokens';

/**
 * A product added yourself that isn't in the catalogue yet (added before D81, or adding it failed):
 * one button puts it there, straight away. It says what others will see before it goes.
 */
export function SendToCatalogue({
  personalProductId,
  quietWhilePending = false,
  hasPhoto = false,
}: {
  personalProductId: string;
  quietWhilePending?: boolean;
  /** It has a photo they added, which they can agree to share (D70). */
  hasPhoto?: boolean;
}) {
  const submission = useSubmission(personalProductId);
  const send = useSendToCatalogue(personalProductId);
  // Off until they say yes: their photo becomes the catalogue photo only with consent (D70).
  const [sharePhoto, setSharePhoto] = useState(false);

  // This is an extra, so a failed lookup leaves the page as it was.
  if (submission.isPending || submission.isLoadingError) return null;
  const latest = submission.data;
  // A product from a link already says it's in review in its Photo coming soon card.
  if (quietWhilePending && latest?.status === 'pending') return null;
  // In the catalogue: the chip by the title says so, and the entry follows the catalogue's name (D83).
  if (latest?.status === 'approved') return null;

  return (
    <Section label="Catalogue">
      {latest?.status === 'pending' ? (
        <AppText variant="bodySoft">Waiting for review. It stays in your products either way.</AppText>
      ) : null}
      {latest?.status === 'rejected' && latest.reviewNote ? (
        <AppText variant="bodySoft">{`Not added to the catalogue before: ${latest.reviewNote}`}</AppText>
      ) : null}

      {canSend(latest) ? (
        <View style={{ gap: space.md }}>
          <AppText variant="bodySoft">
            Only you have it for now. Add it to the catalogue: once we’ve checked it, others can find and rate it. They see its
            brand, name, shade and size, and its photo if that came from a shop or online. Your notes and rating stay private.
          </AppText>
          {hasPhoto ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={styles.title}>Use my photo too</Text>
                <AppText variant="small">If it’s clear, we may cut it out and show it with this product for everyone.</AppText>
              </View>
              <Switch
                value={sharePhoto}
                onValueChange={setSharePhoto}
                accessibilityLabel="Use my photo too"
                accessibilityHint="If it’s clear, we may cut it out and show it with this product for everyone."
                trackColor={{ false: colors.ledge, true: colors.ink }}
                thumbColor={colors.ground}
                ios_backgroundColor={colors.ledge}
                style={{ alignSelf: 'center' }}
              />
            </View>
          ) : null}
          {send.isError ? <Notice>{toAppError(send.error).message}</Notice> : null}
          <Button
            label="Add to the catalogue"
            variant="secondary"
            onPress={() => send.mutate({ note: null, sharePhoto: hasPhoto && sharePhoto })}
            loading={send.isPending}
          />
        </View>
      ) : null}
    </Section>
  );
}

/**
 * A small pill by the title of a product you added yourself: Only you · In review ·
 * In the catalogue · Not added. The Catalogue section further down says more (D56).
 */
export function CatalogueStatus({ personalProductId }: { personalProductId: string }) {
  const submission = useSubmission(personalProductId);
  if (submission.isPending || submission.isLoadingError) return null;
  const s = submission.data;
  const label = catalogueStatusLabel(s);
  return (
    <View style={[pill.wrap, s?.status === 'pending' && pill.review]} accessible accessibilityLabel={`Catalogue: ${label}`}>
      <View style={[pill.dot, s?.status === 'pending' || s?.status === 'approved' ? pill.dotOn : s?.status === 'rejected' ? pill.dotNo : pill.dotOff]} />
      <Text style={pill.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  title: { ...text.strong, color: colors.ink },
});

const pill = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    alignSelf: 'flex-start',
    paddingHorizontal: space.md - 2,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: colors.wash,
  },
  review: { backgroundColor: colors.chip },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOn: { backgroundColor: colors.ink },
  dotNo: { backgroundColor: colors.danger },
  dotOff: { backgroundColor: stone[500] },
  label: { ...text.caption, color: colors.ink },
});

