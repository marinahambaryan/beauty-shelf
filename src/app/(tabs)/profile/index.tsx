import { router } from 'expo-router';
import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { EntryRow } from '@/components/diary';
import { Icon, type IconName } from '@/components/icons';
import { Bottle } from '@/components/shelf';
import { ErrorState, IconButton, LoadingState, Screen } from '@/components/ui';
import { Text, TEXT_GROWS_LITTLE } from '@/components/text';
import { useDiary, useEmpties, useLibrary, useMyReviews, useProfile, useRoutineIds, useToRate } from '@/data/queries';
import { lastedLabel, usuallyLasts } from '@/domain/empties';
import { initialOf } from '@/domain/initial';
import { todayISO } from '@/domain/library';
import { sortProducts, yourProducts } from '@/domain/products';
import { useAuth } from '@/lib/auth';
import { toAppError } from '@/lib/errors';
import { colors, radius, space, stone, text } from '@/theme/tokens';

/** Diary lines on Profile; the rest is behind See all. */
const LATEST = 3;
const PEEK = 4;

/**
 * Your profile (D127): what your shelf adds up to, then the way to everything you keep: all your
 * products in one list, your History, your reviews and what you put away. Have, Want and Empties are
 * on My shelf.
 */
export default function ProfileScreen() {
  const { session } = useAuth();
  const profile = useProfile();
  const library = useLibrary();
  const routine = useRoutineIds();
  const { empties, events } = useEmpties();
  const { groups } = useDiary();
  const reviews = useMyReviews();
  const toRate = useToRate();

  // Your public review name, else the name you gave when signing up (private), else your email's first part.
  const signUpName = typeof session?.user.user_metadata?.name === 'string' ? session.user.user_metadata.name.trim() : '';
  const name = profile.data?.displayName?.trim() || signUpName || session?.user.email?.split('@')[0] || 'You';

  const products = useMemo(() => sortProducts(yourProducts(library.data ?? [], routine), 'added'), [library.data, routine]);
  const archived = useMemo(() => (library.data ?? []).filter((e) => e.archivedAt), [library.data]);
  const lent = archived.filter((e) => e.archiveReason === 'lent').length;
  const open = products.reduce((n, p) => n + p.open.length, 0);
  const year = todayISO().slice(0, 4);
  const usedUp = empties.filter((e) => e.usedUpOn?.startsWith(year)).length;
  const usual = events.data ? usuallyLasts(empties) : null;
  const latest = groups.flatMap((g) => g.rows).flatMap((r) => (r.kind === 'one' ? [r.entry] : r.entries)).slice(0, LATEST);

  const shared = reviews.data?.length ?? 0;
  const reviewLine = reviews.data ? [shared || !toRate.length ? `${shared} shared` : null, toRate.length ? `${toRate.length} to rate` : null].filter(Boolean).join(', ') : ' ';

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.avatar} accessible={false}>
          <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.avatarText}>
            {initialOf(name)}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.name} numberOfLines={1} accessibilityRole="header">
            {name}
          </Text>
          <Text style={styles.meta}>Only you see this page</Text>
        </View>
        <IconButton icon="sliders" onPress={() => router.push('/settings')} accessibilityLabel="Settings" />
      </View>

      {library.isPending ? (
        <LoadingState label="Loading your products" />
      ) : library.isLoadingError ? (
        <ErrorState message={toAppError(library.error).message} onRetry={() => library.refetch()} />
      ) : (
        <>
          <View style={styles.numbers}>
            <Number value={String(open)} label="open now" />
            <Number value={String(usedUp)} label={`used up in ${year}`} />
            {/* Needs one with both dates: until then there's nothing to say. */}
            {usual ? <Number value={lastedLabel(usual)} label="one usually lasts" /> : null}
          </View>

          <Row
            icon="list"
            title="All products"
            sub="In one list, with sorting and dates"
            onPress={() => router.push('/products')}
            right={
              <View style={styles.peek} accessible={false} importantForAccessibility="no-hide-descendants">
                {products.slice(0, PEEK).map(({ key, entry: e }) => (
                  <View key={key} style={styles.peeking}>
                    <Bottle uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} scale={0.4} photoHeight={36} />
                  </View>
                ))}
              </View>
            }
          />

          <View>
            <View style={styles.diaryHead}>
              <Text style={styles.section} accessibilityRole="header">
                History
              </Text>
              {latest.length ? (
                <Pressable onPress={() => router.push('/diary')} accessibilityRole="button" accessibilityLabel="See all of your history" hitSlop={12} style={({ pressed }) => pressed && styles.pressed}>
                  <Text style={styles.all}>See all</Text>
                </Pressable>
              ) : null}
            </View>
            {latest.length ? latest.map((e) => <EntryRow key={e.id} entry={e} />) : <Text style={styles.meta}>What you add, open and use up is written down here.</Text>}
          </View>

          <View>
            <Row icon="star" title="Your reviews" sub={reviewLine} onPress={() => router.push('/your-reviews')} />
            <Row
              icon="archive"
              title="Archived"
              sub={archived.length ? `${archived.length} ${archived.length === 1 ? 'product' : 'products'}${lent ? `, ${lent} lent` : ''}` : 'Nothing archived'}
              onPress={() => router.push('/archived')}
            />
          </View>
        </>
      )}
    </Screen>
  );
}

function Number({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.number} accessible accessibilityLabel={`${value} ${label}`}>
      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.value} numberOfLines={1}>
        {value}
      </Text>
      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.label}>
        {label}
      </Text>
    </View>
  );
}

function Row({ icon, title, sub, onPress, right }: { icon: IconName; title: string; sub: string; onPress: () => void; right?: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Icon name={icon} size={20} />
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.meta}>{sub}</Text>
      </View>
      {right}
      <Icon name="chevronRight" size={16} strokeWidth={2} color={stone[500]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.55 },
  // Room under the last row for the floating tab bar.
  content: { gap: space.xl, paddingBottom: 120 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.tile, borderWidth: 1, borderColor: colors.ledge, alignItems: 'center', justifyContent: 'center' },
  avatarText: { ...text.subheading, color: colors.ink },
  name: { ...text.subheading, color: colors.ink },
  meta: { ...text.caption, color: colors.inkSoft },
  numbers: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingVertical: space.lg, paddingHorizontal: 18, borderRadius: radius.lg, backgroundColor: colors.wash },
  number: { flexShrink: 1 },
  value: { ...text.heading, color: colors.ink },
  label: { ...text.small, color: colors.inkSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 68, borderBottomWidth: 1, borderColor: colors.rule },
  rowTitle: { ...text.strong, color: colors.ink },
  peek: { flexDirection: 'row' },
  peeking: { width: 22, height: 40, alignItems: 'center', justifyContent: 'flex-end', overflow: 'visible' },
  diaryHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 },
  section: { ...text.section, color: colors.ink },
  all: { ...text.strongSm, color: colors.ink, textDecorationLine: 'underline' },
});
