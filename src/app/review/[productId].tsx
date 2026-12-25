import { useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { RatingInput } from '@/components/rating';
import { AppText, Button, ErrorState, LoadingState, Notice, Screen, Section, TextField, TopBar, useAnnounce } from '@/components/ui';
import { useDeleteReview, useSaveReview, useUpdateItem } from '@/data/mutations';
import { useLibraryItem, useMyReview, useProfile } from '@/data/queries';
import type { MyReview } from '@/data/reviews';
import { displayNameSchema, reviewBodySchema } from '@/domain/validation';
import { useAuth } from '@/lib/auth';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { colors, radius, space } from '@/theme/tokens';

/**
 * Rate and review a catalogue product for everyone. Says up front what becomes public
 * (stars, text, your name) and what doesn't (your library, status, notes, dates).
 */
export default function ReviewScreen() {
  const params = useLocalSearchParams<{ productId: string; name?: string; entry?: string; rating?: string }>();
  const mine = useMyReview(params.productId);
  const profile = useProfile();

  if (mine.isPending || profile.isPending) {
    return (
      <Screen card bottomInset>
        <TopBar onBack={() => goBack()} icon="close" backLabel="Close" title="Your rating" />
        <LoadingState />
      </Screen>
    );
  }
  // Without knowing whether you already have a review, an empty form could write over it.
  const unread = mine.data === undefined ? mine : profile.data === undefined ? profile : null;
  if (unread) {
    return (
      <Screen card bottomInset>
        <TopBar onBack={() => goBack()} icon="close" backLabel="Close" title="Your rating" />
        <ErrorState message={toAppError(unread.error).message} onRetry={() => unread.refetch()} />
      </Screen>
    );
  }
  return (
    <ReviewForm
      productId={params.productId}
      productName={params.name ?? 'this product'}
      entryId={params.entry}
      existing={mine.data ?? null}
      privateRating={Number(params.rating) || null}
      hasName={Boolean(profile.data?.displayName?.trim())}
      onReload={async () => {
        const latest = await mine.refetch();
        return latest.isSuccess ? latest.data : undefined;
      }}
    />
  );
}

function ReviewForm({
  productId,
  productName,
  entryId,
  existing,
  privateRating,
  hasName,
  onReload,
}: {
  productId: string;
  productName: string;
  entryId?: string;
  existing: MyReview | null;
  /** The stars you gave privately: a first review starts from them. */
  privateRating: number | null;
  hasName: boolean;
  /** Your review as stored now; undefined if it couldn't be read. */
  onReload: () => Promise<MyReview | null | undefined>;
}) {
  // The review this form edits. It stays as it was when a newer one arrives while you type,
  // so your text is never swapped out; saving then says it changed, with Reload.
  const [base, setBase] = useState(existing);
  const [rating, setRating] = useState<number | null>(existing?.rating ?? privateRating);
  const [body, setBody] = useState(existing?.body ?? '');
  const [leaving, setLeaving] = useState(false);
  const dirty = rating !== (base?.rating ?? privateRating) || body !== (base?.body ?? '');
  const startFrom = (review: MyReview | null) => {
    setBase(review);
    setRating(review?.rating ?? privateRating);
    setBody(review?.body ?? '');
  };
  if (!leaving && !dirty && (existing?.id !== base?.id || existing?.version !== base?.version)) startFrom(existing);
  const { session } = useAuth();
  // Start from the name given at sign-up; it only becomes public once you post.
  const [name, setName] = useState(() =>
    typeof session?.user.user_metadata?.name === 'string' ? session.user.user_metadata.name : '',
  );
  const [errors, setErrors] = useState<{ body?: string; name?: string; rating?: string }>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const save = useSaveReview();
  const remove = useDeleteReview();
  const entry = useLibraryItem(entryId).entry;
  const updateItem = useUpdateItem();
  useAnnounce(errors.rating);
  /** What was wrong with a field goes as soon as it's changed. */
  const fixed = (field: keyof typeof errors) => setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));

  const allowLeaving = usePreventRemove(dirty && !leaving, ({ repeat }) => {
    const discard = () => {
      setLeaving(true);
      repeat();
    };
    if (process.env.EXPO_OS === 'web') {
      if (globalThis.confirm?.('Discard your changes?')) discard();
      return;
    }
    Alert.alert('Discard your changes?', 'What you wrote here isn’t saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: discard },
    ]);
  });
  /** Closes after a post or a delete, without asking. */
  const leave = () => {
    setLeaving(true);
    allowLeaving();
    goBack();
  };
  const reload = async () => {
    const latest = await onReload();
    if (latest === undefined) return;
    startFrom(latest);
    setErrors({});
    save.reset();
  };

  // Stars alone show no name; only a written review does, so only then is a name needed (D104).
  const needsName = !hasName && body.trim() !== '';

  const post = () => {
    const text = reviewBodySchema.safeParse(body);
    const display = displayNameSchema.safeParse(name);
    const next = {
      rating: rating ? undefined : 'Choose 1 to 5 stars.',
      body: text.success ? undefined : text.error.issues[0]?.message,
      name: !needsName || (display.success && display.data) ? undefined : 'Add your name. It shows with your review.',
    };
    setErrors(next);
    if (next.rating || next.body || next.name || !rating || !text.success) return;
    save.mutate(
      {
        productId,
        rating,
        body: text.data,
        existing: base,
        displayName: !needsName || !display.success ? undefined : (display.data ?? undefined),
      },
      {
        onSuccess: () => {
          // Keep your private rating in step, so "My rating" sorting matches what you shared.
          if (entry && entry.rating !== rating) updateItem.mutate({ id: entry.id, version: entry.version, patch: { rating } });
          leave();
        },
      },
    );
  };

  const doDelete = () => base && remove.mutate({ id: base.id, productId }, { onSuccess: leave });
  const askDelete = () => {
    if (process.env.EXPO_OS === 'web') return setConfirmDelete(true);
    Alert.alert('Delete your review?', 'Others won’t see your stars or text anymore. The product stays with yours.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: doDelete },
    ]);
  };
  const failure = save.error ?? remove.error;
  const conflict = save.isError && toAppError(save.error).kind === 'conflict';

  return (
    <Screen card bottomInset contentStyle={styles.content}>
      <TopBar onBack={() => goBack()} icon="close" backLabel="Close" title={base ? 'Edit your review' : 'Rate and review'} />
      <AppText variant="heading">{productName}</AppText>

      <View style={styles.notice}>
        <AppText variant="body">Your stars are public. A review you write shows with your name.</AppText>
        <AppText variant="bodySoft">Your products, notes and dates stay private.</AppText>
      </View>

      <Section label="Your rating">
        <RatingInput
          value={rating}
          onChange={(v) => {
            setRating(v);
            fixed('rating');
          }}
        />
        {errors.rating ? <AppText variant="small" style={styles.error}>{errors.rating}</AppText> : null}
      </Section>

      <TextField
        label="Your review (optional)"
        placeholder="How it feels, how long it lasts, who it suits"
        value={body}
        onChangeText={(v) => {
          setBody(v);
          fixed('body');
        }}
        error={errors.body}
        multiline
        maxLength={2000}
      />

      {needsName ? (
        <TextField
          label="Your name"
          autoCorrect={false}
          placeholder="Your first name"
          value={name}
          onChangeText={(v) => {
            setName(v);
            fixed('name');
          }}
          error={errors.name}
          hint="Shown next to everything you review. You can change it in Settings."
          maxLength={60}
          autoComplete="name"
        />
      ) : null}

      {conflict ? (
        <>
          <Notice>Your review changed on another device. Reload to see that version. What you wrote here goes, so copy it first if you want it.</Notice>
          <Button label="Reload" variant="secondary" onPress={reload} />
        </>
      ) : failure ? (
        <Notice>{toAppError(failure).message}</Notice>
      ) : null}
      <Button label={base ? 'Save review' : 'Post'} onPress={post} loading={save.isPending} disabled={remove.isPending} />

      {base ? (
        confirmDelete ? (
          <View style={styles.confirm} accessibilityRole="alert">
            <AppText variant="label">Delete your review?</AppText>
            <AppText variant="body">Others won’t see your stars or text anymore. The product stays with yours.</AppText>
            <Button label="Delete" variant="danger" onPress={doDelete} loading={remove.isPending} />
            <Button label="Cancel" variant="plain" onPress={() => setConfirmDelete(false)} />
          </View>
        ) : (
          <Button label="Delete review" variant="plain" onPress={askDelete} disabled={save.isPending} />
        )
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg },
  notice: { gap: 2, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.tile },
  error: { color: colors.danger },
  confirm: { gap: space.md, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.dangerWash },
});
