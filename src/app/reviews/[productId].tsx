import { useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';

import { ReviewRow } from '@/components/reviews';
import { AppText, Button, EmptyState, ErrorState, LoadingState, Notice, Screen, TopBar } from '@/components/ui';
import { useReviewPages } from '@/data/queries';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { space } from '@/theme/tokens';

/** Every written review of a product, newest first. */
export default function AllReviewsScreen() {
  const params = useLocalSearchParams<{ productId: string; name?: string }>();
  const reviews = useReviewPages(params.productId);
  // A review posted while you read moves the rest down a place, so one can come twice.
  const list = [...new Map((reviews.data?.pages.flat() ?? []).map((r) => [r.id, r])).values()];

  return (
    <Screen bottomInset contentStyle={styles.content}>
      <TopBar onBack={() => goBack()} title="Reviews" />
      {params.name ? <AppText variant="heading">{params.name}</AppText> : null}
      {reviews.isPending ? (
        <LoadingState label="Loading reviews" />
      ) : reviews.isError && !reviews.data ? (
        <ErrorState message={toAppError(reviews.error).message} onRetry={() => reviews.refetch()} />
      ) : !list.length ? (
        <EmptyState title="No reviews yet" body="Be the first to say what you think." />
      ) : (
        <>
          {list.map((r) => (
            <ReviewRow key={r.id} review={r} />
          ))}
          {reviews.isFetchNextPageError ? <Notice>{toAppError(reviews.error).message}</Notice> : null}
          {reviews.hasNextPage ? (
            <Button label="Show more" variant="secondary" onPress={() => reviews.fetchNextPage()} loading={reviews.isFetchingNextPage} />
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ content: { gap: space.sm } });
