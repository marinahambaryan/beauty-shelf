import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { EmptyWords } from '@/components/empty-shelf';
import { Icon } from '@/components/icons';
import { PageHead } from '@/components/page-head';
import { ProductLine, RowButton } from '@/components/product-line';
import { Text } from '@/components/text';
import { LoadingState, Screen } from '@/components/ui';
import { useLibrary, useMyReviews, useToRate } from '@/data/queries';
import { dateLabel, todayISO } from '@/domain/library';
import { productLine } from '@/domain/products';
import { useLeaveEmptyPage } from '@/lib/use-leave-empty-page';
import { colors, space, text } from '@/theme/tokens';

/** Your reviews (D127): the ones you shared, and what you have that you haven't rated. */
export default function YourReviewsScreen() {
  const reviews = useMyReviews();
  const library = useLibrary();
  const toRate = useToRate();
  // Products only you see for now (D88): so are your stars.
  const notPublic = new Set((library.data ?? []).flatMap((e) => (e.productId && e.productIsPublic === false ? [e.productId] : [])));
  const loaded = reviews.data !== undefined && library.data !== undefined;
  useLeaveEmptyPage({ reads: [reviews, library], found: loaded, what: 'Your reviews', again: '/your-reviews' });

  return (
    <Screen bottomInset>
      <PageHead title="Your reviews" back="/profile" />
      {!loaded ? (
        <LoadingState label="Loading your reviews" closes />
      ) : !reviews.data?.length && !toRate.length ? (
        <EmptyWords title="No reviews yet" body="Once you have a product or used it up, you can rate it here. Reviews are public, with your name." />
      ) : (
        <>
          {reviews.data?.length ? (
            <View>
              <Text style={styles.kicker} accessibilityRole="header">
                SHARED
              </Text>
              {reviews.data.map((r) => (
                <Pressable
                  key={r.id}
                  onPress={() => router.push({ pathname: '/review/[productId]', params: { productId: r.productId, name: r.name } })}
                  accessibilityRole="button"
                  accessibilityLabel={`${r.brand}, ${r.name}. You gave it ${r.rating} out of 5. ${r.body ?? ''}`}
                  accessibilityHint="Opens your review to edit it"
                  style={({ pressed }) => [styles.review, pressed && styles.pressed]}
                >
                  <View pointerEvents="none" style={styles.noRule}>
                    <ProductLine
                      product={r}
                      sub={
                        <View style={styles.stars}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Icon key={n} name="star" size={14} filled={n <= r.rating} />
                          ))}
                        </View>
                      }
                    />
                  </View>
                  {r.body ? (
                    <Text style={styles.body} numberOfLines={4}>
                      {r.body}
                    </Text>
                  ) : null}
                  <Text style={styles.when}>{`Shared ${dateLabel(todayISO(new Date(r.updatedAt)))} · ${notPublic.has(r.productId) ? 'Not public yet' : 'Public'}`}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {toRate.length ? (
            <View>
              <Text style={styles.kicker} accessibilityRole="header">
                TO RATE
              </Text>
              {toRate.map((p) => (
                <ProductLine
                  key={p.key}
                  product={p.entry}
                  sub={productLine(p)}
                  onPress={() => router.push({ pathname: '/item/[id]', params: { id: p.entry.id } })}
                  right={
                    <RowButton
                      label="Rate"
                      accessibilityLabel={`Rate ${p.entry.name}`}
                      onPress={() =>
                        router.push({
                          pathname: '/review/[productId]',
                          params: { productId: p.entry.productId!, name: p.entry.name, ...(p.entry.rating ? { rating: String(p.entry.rating) } : {}) },
                        })
                      }
                    />
                  }
                />
              ))}
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  kicker: { ...text.kicker, color: colors.inkSoft },
  review: { borderBottomWidth: 1, borderColor: colors.rule, paddingBottom: space.md, gap: space.xs },
  // The line goes under the words here.
  noRule: { marginBottom: -1, overflow: 'hidden' },
  stars: { flexDirection: 'row', gap: 2, marginTop: 3 },
  body: { ...text.body, color: colors.ink },
  when: { ...text.small, color: colors.inkSoft },
  pressed: { opacity: 0.55 },
});
