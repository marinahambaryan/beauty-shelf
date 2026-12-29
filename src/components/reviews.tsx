import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { useMyReview, useRatingSummary, useReviews } from '@/data/queries';
import type { PublicReview } from '@/data/reviews';
import { whenLabel } from '@/domain/events';
import { initialOf } from '@/domain/initial';
import { starFill } from '@/domain/rating';
import { colors, fonts, space, text } from '@/theme/tokens';
import { Icon } from './icons';
import { ReportReviewSheet } from './report-problem';
import { AppText, Button, LoadingState, TextAction } from './ui';
import { Text, TEXT_GROWS_LITTLE } from './text';

/** On a line of its own: "Today", not "today". */
const startCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Five small stars, filled up to the rating (an average can end on a half); read as one value. */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <View style={styles.stars} accessible accessibilityRole="image" accessibilityLabel={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = starFill(value, n);
        return (
          <View key={n}>
            <Icon name="star" size={size} filled={fill === 'full'} />
            {fill === 'half' ? (
              <View style={[styles.half, { width: size / 2 }]}>
                <Icon name="star" size={size} filled />
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** "★ 4.3 (128)" beside a product's name; nothing until someone has rated it. */
export function RatingLine({ productId, separator = false }: { productId: string | null; separator?: boolean }) {
  const summary = useRatingSummary(productId);
  const s = summary.data;
  if (!s || !s.ratings || s.average === null) return null;
  return (
    <View style={styles.line} accessible accessibilityLabel={`Rated ${s.average} out of 5 by ${s.ratings} ${s.ratings === 1 ? 'person' : 'people'}`}>
      {separator ? <Text style={styles.lineCount}>·</Text> : null}
      <Icon name="star" size={14} filled />
      <Text style={styles.lineValue}>{s.average.toFixed(1)}</Text>
      <Text style={styles.lineCount}>{`(${s.ratings})`}</Text>
    </View>
  );
}

const reviewHref = (productId: string, name: string, rating?: number | null) => ({
  pathname: '/review/[productId]' as const,
  params: { productId, name, ...(rating ? { rating: String(rating) } : {}) },
});

/**
 * Your public rating and review for a catalogue product: what everyone sees with your
 * name. Until you share one, it says so — a rating you gave privately stays private.
 */
export function YourReview({
  productId,
  productName,
  privateRating,
  canRate,
  onlyYou = false,
  unsaved = false,
}: {
  productId: string;
  productName: string;
  privateRating: number | null;
  /** In Have or Empties (D100). Without it you can still edit or delete a review you posted. */
  canRate: boolean;
  /** The product isn't public yet (D88): your stars show to others once it is. */
  onlyYou?: boolean;
  /** The page has unsaved changes. Posting updates your private rating, and the page starts fresh from that. */
  unsaved?: boolean;
}) {
  const mine = useMyReview(productId);
  const review = mine.data;
  const open = () => {
    if (unsaved) {
      if (process.env.EXPO_OS !== 'web') Alert.alert('Save or discard your changes first');
      return;
    }
    router.push(reviewHref(productId, productName, review?.rating ?? privateRating));
  };

  return (
    <Block
      title="Your rating"
      right={
        // Not over a rating only you can see: the two would contradict each other.
        mine.isPending || (!review && privateRating && canRate) ? null : (
          <View style={styles.publicTag}>
            <Icon name={onlyYou ? 'lock' : 'globe'} size={14} strokeWidth={2} />
            <Text style={styles.publicLabel}>{onlyYou ? 'Not public yet' : 'Public'}</Text>
          </View>
        )
      }
    >
      {mine.isPending ? (
        <LoadingState label="Loading your rating" />
      ) : review ? (
        <View style={styles.mine}>
          <View style={styles.mineHead}>
            <Stars value={review.rating} size={18} />
            <TextAction label="Edit" onPress={open} />
          </View>
          {review.body ? <AppText variant="body">{review.body}</AppText> : null}
          <AppText variant="small">{onlyYou ? 'Others see it once this product is public.' : `Shared ${whenLabel(review.updatedAt)}`}</AppText>
        </View>
      ) : !canRate ? (
        <View style={styles.prompt}>
          <AppText variant="bodySoft">You can rate it once it’s in Have or Empties.</AppText>
        </View>
      ) : (
        <View style={styles.prompt}>
          {privateRating ? (
            <>
              <View style={styles.mineHead}>
                <Stars value={privateRating} size={18} />
              </View>
              <AppText variant="bodySoft">{onlyYou ? 'Only you can see this rating. Share it, and others see it once this product is public.' : 'Only you can see this rating. Share it so others can see it too.'}</AppText>
              <Button label="Share my rating" variant="secondary" onPress={open} />
            </>
          ) : (
            <>
              <AppText variant="bodySoft">{onlyYou ? 'Others see your rating once this product is public. A review you write shows with your name.' : 'Rate it for everyone. A review you write shows with your name.'}</AppText>
              <Button label="Rate and review" variant="secondary" onPress={open} />
            </>
          )}
        </View>
      )}
    </Block>
  );
}

/** A section as the product page draws it: an 18 pt title, something on the right, then the content. */
function Block({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.block}>
      <View style={styles.blockHead}>
        <Text style={styles.blockTitle} accessibilityRole="header">
          {title}
        </Text>
        {right}
      </View>
      {children}
    </View>
  );
}

/** One written review, as anyone reads it. Someone else's can be reported (D129). */
export function ReviewRow({ review }: { review: PublicReview }) {
  const [reporting, setReporting] = useState(false);
  return (
    <View style={styles.review}>
      <View style={styles.reviewHead}>
        <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.avatarLetter}>{initialOf(review.authorName) || '·'}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.author}>{review.isMine ? `${review.authorName} (you)` : review.authorName}</Text>
          <View style={styles.metaRow}>
            <Text style={styles.meta}>{startCase(whenLabel(review.updatedAt))}</Text>
            {review.isMine ? null : (
              <>
                <Text style={styles.meta}>·</Text>
                <Pressable
                  onPress={() => setReporting(true)}
                  accessibilityRole="button"
                  accessibilityLabel={`Report ${review.authorName}’s review`}
                  hitSlop={{ top: 14, bottom: 14, left: 8, right: 16 }}
                  style={({ pressed }) => pressed && styles.pressed}
                >
                  <Text style={[styles.meta, styles.report]}>Report</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
        <Stars value={review.rating} size={12} />
      </View>
      <AppText variant="body">{review.body}</AppText>
      {review.isMine ? null : <ReportReviewSheet visible={reporting} onClose={() => setReporting(false)} reviewId={review.id} />}
    </View>
  );
}

/** "From everyone": the average, how the stars spread, and the newest written reviews. */
export function FromEveryone({
  productId,
  productName,
  bare = false,
  mine,
}: {
  productId: string;
  productName: string;
  /** No "From everyone" title, for the product page's Reviews tab. */
  bare?: boolean;
  /** Your own rating, shown between the summary and the reviews. */
  mine?: ReactNode;
}) {
  const summary = useRatingSummary(productId);
  const reviews = useReviews(productId, 3);
  const s = summary.data;
  if (summary.isPending || !s) return mine ? <>{mine}</> : null;

  const body = (
    <>
      {!s.ratings || s.average === null ? (
        <>
          <AppText variant="bodySoft">{mine ? 'No ratings yet — be the first.' : 'No ratings yet.'}</AppText>
          {mine}
        </>
      ) : (
        <>
          <View style={styles.summary}>
            <View style={styles.average}>
              <Text style={styles.averageValue}>{s.average.toFixed(1)}</Text>
              <Stars value={s.average} />
              <Text style={styles.meta}>{`${s.ratings} ${s.ratings === 1 ? 'rating' : 'ratings'}`}</Text>
              <Text style={styles.meta}>{`${s.reviews} ${s.reviews === 1 ? 'review' : 'reviews'}`}</Text>
            </View>
            <View style={styles.bars} accessible accessibilityLabel={s.histogram.map((n, i) => `${5 - i} star${i === 4 ? '' : 's'}: ${n}`).join(', ')}>
              {s.histogram.map((n, i) => {
                const all = Math.max(s.histogram.reduce((sum, c) => sum + c, 0), 1);
                return (
                  <View key={i} style={styles.barRow}>
                    <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.barLabel}>{5 - i}</Text>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${Math.round((n / all) * 100)}%` }]} />
                    </View>
                    <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.barCount}>{n}</Text>
                  </View>
                );
              })}
            </View>
          </View>
          {mine}
          {/* Yours is in the card just above. */}
          {(reviews.data ?? []).filter((r) => !(mine && r.isMine)).map((r) => (
            <ReviewRow key={r.id} review={r} />
          ))}
          {s.reviews > 3 ? (
            <Button
              label={`See all ${s.reviews} reviews`}
              variant="secondary"
              onPress={() => router.push({ pathname: '/reviews/[productId]', params: { productId, name: productName } })}
            />
          ) : null}
        </>
      )}
    </>
  );
  return bare ? <View style={styles.block}>{body}</View> : <Block title="From everyone">{body}</Block>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stars: { flexDirection: 'row', gap: 1 },
  half: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lineValue: { ...text.strongSm, color: colors.ink },
  lineCount: { ...text.bodySm, color: colors.inkSoft },
  publicTag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  publicLabel: { ...text.small, color: colors.inkSoft },
  block: { gap: space.md },
  blockHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md },
  blockTitle: { ...text.lead, color: colors.ink },
  mine: { gap: space.sm, padding: space.lg, borderRadius: 16, backgroundColor: colors.wash },
  mineHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  prompt: { gap: space.md },
  summary: { flexDirection: 'row', gap: space.xl, alignItems: 'center', padding: 18, borderRadius: 18, borderWidth: 1, borderColor: colors.border },
  average: { minWidth: 96, gap: 4 },
  averageValue: { fontFamily: fonts.semibold, fontSize: 40, lineHeight: 44, letterSpacing: -1, color: colors.ink },
  bars: { flex: 1, gap: 5 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  barLabel: { minWidth: 10, ...text.small, color: colors.inkSoft },
  barTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.chip, overflow: 'hidden' },
  barFill: { height: 6, backgroundColor: colors.ink },
  barCount: { minWidth: 26, textAlign: 'right', ...text.small, color: colors.inkSoft },
  review: { gap: space.sm, paddingVertical: space.md, borderBottomWidth: 1, borderColor: colors.rule },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { ...text.name, color: colors.ink },
  author: { ...text.strongSm, color: colors.ink },
  meta: { ...text.small, color: colors.inkSoft },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 5 },
  report: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.55 },
});
