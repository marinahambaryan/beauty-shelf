import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import type { Existing } from '@/data/find-existing';
import { ownershipLabel, type ProductCategory } from '@/domain/library';
import type { NameCandidate } from '@/domain/product-names';
import { colors, fonts, radius, space, text } from '@/theme/tokens';
import { Icon } from './icons';
import { Bottle } from './shelf';
import { Sheet } from './sheet';
import { Text } from './text';

export type WhichOne = {
  brand: string;
  /** What they typed for the name. */
  typed: string;
  category: ProductCategory;
  /** What Beauty Shelf has that fits: same brand, the name holds the words typed (yours first). */
  closes: Existing[];
  /** Full names found online for a short name; null while still looking, [] when none. */
  names: NameCandidate[] | null;
  /** Where it will go: "Have". */
  where: string;
};

/**
 * "Which one is it?" (D82, canvas A2): after Add, for a short name or a close fit. What Beauty
 * Shelf has comes first, then full names shop pages use (with a photo and their shops), then
 * keeping what was typed. One tap and it's added.
 */
export function WhichOneSheet({
  which,
  onClosing,
  onClose,
  onPickClose,
  onPickName,
  onKeep,
}: {
  which: WhichOne | null;
  /** Something was tapped, or it's being closed: before the closing motion. */
  onClosing?: () => void;
  onClose: () => void;
  onPickClose: (close: Existing) => void;
  onPickName: (name: NameCandidate) => void;
  onKeep: () => void;
}) {
  return (
    <Sheet visible={which !== null} onClosing={onClosing} onClose={onClose}>
      {(close) =>
        which ? (
          <View style={styles.body}>
            <Text style={styles.kicker}>{`${which.brand} · ${which.typed}`.toUpperCase()}</Text>
            <Text style={styles.title} accessibilityRole="header">
              Which one is it?
            </Text>
            <Text style={styles.small}>{`Tap one to add it to ${which.where}.${which.closes.some((c) => c.kind === 'library') ? ' One you already have opens instead.' : ''}`}</Text>
            <View style={styles.list}>
              {which.closes.map((c) => (
                <CloseRow
                  key={c.kind === 'library' ? c.entry.id : c.product.productId}
                  existing={c}
                  onPress={() => close(() => onPickClose(c))}
                />
              ))}
              {which.names === null ? (
                <View style={styles.looking} accessibilityLiveRegion="polite">
                  <ActivityIndicator color={colors.ink} />
                  <Text style={styles.small}>{`Looking for ${which.brand} ${which.typed} online…`}</Text>
                </View>
              ) : (
                which.names.map((n) => (
                  <Row
                    key={n.name}
                    thumb={n.photoThumb ? <Image source={{ uri: n.photoThumb }} style={styles.photo} contentFit="contain" /> : <Bottle uri={null} category={which.category} name={n.name} scale={0.45} photoHeight={52} />}
                    name={n.name}
                    sub={`Found on ${n.shops.slice(0, 3).map((s) => s.host).join(', ')}${n.shops.length > 3 ? ` and ${n.shops.length - 3} more` : ''}`}
                    onPress={() => close(() => onPickName(n))}
                  />
                ))
              )}
              <Row
                thumb={<Bottle uri={null} category={which.category} name={which.typed} scale={0.45} photoHeight={52} />}
                dashed
                name={`Keep “${which.typed}”`}
                sub="Add it with the name you typed"
                onPress={() => close(onKeep)}
                last
              />
            </View>
            {which.names?.length ? (
              <View style={styles.privacy}>
                <Icon name="info" size={14} color={colors.inkSoft} />
                <Text style={[styles.small, styles.flex]}>Names, photos and shops come from shop pages. If the product has no photo in Beauty Shelf yet, others may see the one you pick.</Text>
              </View>
            ) : null}
          </View>
        ) : null
      }
    </Sheet>
  );
}

function CloseRow({ existing, onPress }: { existing: Existing; onPress: () => void }) {
  const mine = existing.kind === 'library' ? existing.entry : null;
  const product = existing.kind === 'catalogue' ? existing.product : null;
  const name = mine?.name ?? product?.name ?? '';
  return (
    <Row
      thumb={
        <Bottle
          uri={mine ? mine.imageUrl : (product?.imageUrl ?? null)}
          own={mine?.ownPhoto ?? false}
          category={mine?.category ?? product?.category ?? 'other'}
          name={name}
          scale={0.45}
          photoHeight={52}
        />
      }
      name={name}
      sub={mine ? `Opens yours, in ${mine.archivedAt ? 'Archived' : ownershipLabel[mine.ownershipStatus]}` : 'In Beauty Shelf'}
      tag={mine ? 'Yours' : 'In Beauty Shelf'}
      onPress={onPress}
    />
  );
}

function Row({
  thumb,
  name,
  sub,
  tag,
  dashed = false,
  last = false,
  onPress,
}: {
  thumb: React.ReactNode;
  name: string;
  sub: string;
  tag?: string;
  dashed?: boolean;
  last?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[name, sub, tag].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.row, !last && styles.rule, pressed && styles.pressed]}
    >
      <View style={[styles.thumb, dashed && styles.dashed]}>{thumb}</View>
      <View style={styles.flex}>
        <Text style={styles.name} numberOfLines={2}>
          {name}
        </Text>
        <Text style={styles.small} numberOfLines={2}>
          {sub}
        </Text>
      </View>
      {tag ? <Text style={styles.tag}>{tag}</Text> : null}
      <Icon name="chevronRight" size={14} color={colors.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.xs },
  kicker: { ...text.caption, fontFamily: fonts.semibold, letterSpacing: 1, color: colors.inkSoft },
  title: { ...text.subheading, color: colors.ink },
  small: { ...text.caption, color: colors.inkSoft },
  list: { marginTop: space.sm },
  looking: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 72 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm + 2, minHeight: 72 },
  rule: { borderBottomWidth: 1, borderColor: colors.rule },
  thumb: {
    width: 52,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: colors.tile,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: space.xs,
    overflow: 'hidden',
  },
  photo: { width: 46, height: 56 },
  dashed: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.ledge },
  flex: { flex: 1 },
  name: { ...text.strong, color: colors.ink },
  tag: { ...text.caption, fontFamily: fonts.semibold, color: colors.ink, backgroundColor: colors.chip, paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.md, overflow: 'hidden' },
  privacy: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start', marginTop: space.sm },
  pressed: { opacity: 0.55 },
});
