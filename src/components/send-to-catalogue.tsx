import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { AppText, Button, Notice, Section, TextField } from '@/components/ui';
import { useSendToCatalogue } from '@/data/mutations';
import { useSubmission } from '@/data/queries';
import { canSend, catalogueStatusLabel } from '@/domain/submissions';
import { submissionNoteSchema } from '@/domain/validation';
import { toAppError } from '@/lib/errors';
import { colors, radius, space, stone, text } from '@/theme/tokens';

/**
 * Lets a person share a product they added manually. Nothing leaves their library until they
 * do this, so the form says exactly who sees what before they send it (D22).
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
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string>();
  // Off until they say yes: their photo becomes the catalogue photo only with consent (D70).
  const [sharePhoto, setSharePhoto] = useState(false);

  // This is an extra, so a failed lookup leaves the page as it was.
  if (submission.isPending || submission.isError) return null;
  const latest = submission.data;
  // A product from a link already says it's in review in its Photo coming soon card.
  if (quietWhilePending && latest?.status === 'pending') return null;

  const submit = () => {
    const parsed = submissionNoteSchema.safeParse(note);
    if (!parsed.success) return setNoteError(parsed.error.issues[0]?.message);
    setNoteError(undefined);
    send.mutate({ note: parsed.data, sharePhoto: hasPhoto && sharePhoto }, { onSuccess: () => setOpen(false) });
  };

  return (
    <Section label="Catalogue">
      {latest?.status === 'pending' ? (
        <AppText variant="bodySoft">Waiting for review. It stays in your library either way.</AppText>
      ) : null}
      {latest?.status === 'approved' ? (
        <AppText variant="bodySoft">Added to the catalogue, so others can find it too. Your entry stays as it is.</AppText>
      ) : null}
      {latest?.status === 'rejected' ? (
        <AppText variant="bodySoft">
          {latest.reviewNote ? `Not added to the catalogue: ${latest.reviewNote}` : 'Not added to the catalogue.'}
        </AppText>
      ) : null}

      {canSend(latest) && !open ? (
        <>
          {latest === null ? (
            <AppText variant="bodySoft">Think others would want this? Suggest it for the catalogue, so they can find it and rate it.</AppText>
          ) : null}
          <Button
            label={latest === null ? 'Suggest for the catalogue' : 'Suggest again'}
            variant="secondary"
            onPress={() => setOpen(true)}
          />
        </>
      ) : null}

      {canSend(latest) && open ? (
        <View style={{ gap: space.md }}>
          <AppText variant="bodySoft">
            We’ll review its brand, name, shade or size and your photo, along with your email. Your notes and rating stay
            private.
          </AppText>
          <TextField
            label="Anything to add?"
            placeholder="Where you found it"
            value={note}
            onChangeText={setNote}
            error={noteError}
            multiline
            maxLength={500}
          />
          {hasPhoto ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Text style={styles.title}>Use my photo too</Text>
                <AppText variant="small">If it’s clear, we cut it out and show it with this product for everyone.</AppText>
              </View>
              <Switch
                value={sharePhoto}
                onValueChange={setSharePhoto}
                accessibilityLabel="Use my photo too"
                accessibilityHint="If it’s clear, we cut it out and show it with this product for everyone."
                trackColor={{ false: colors.ledge, true: colors.ink }}
                thumbColor={colors.ground}
                ios_backgroundColor={colors.ledge}
              />
            </View>
          ) : null}
          {send.isError ? <Notice>{toAppError(send.error).message}</Notice> : null}
          <Button label="Send" onPress={submit} loading={send.isPending} />
          <Button label="Cancel" variant="plain" onPress={() => setOpen(false)} disabled={send.isPending} />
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
  if (submission.isPending || submission.isError) return null;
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

