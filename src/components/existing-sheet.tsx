import { StyleSheet, View } from 'react-native';

import type { Existing } from '@/data/find-existing';
import { ownershipLabel } from '@/domain/library';
import { colors, fonts, radius, space, text } from '@/theme/tokens';
import { Bottle } from './shelf';
import { Sheet } from './sheet';
import { Button, TextAction } from './ui';
import { Text } from './text';

/**
 * "Already in your library" / "Is it this one?" (D69, canvas AddDupHave and AddDupCatalogue).
 * Shown when what you're adding matches a product you have, or one in the catalogue. Either
 * way you can still add your own.
 */
export function ExistingSheet({
  existing,
  onClose,
  onOpen,
  onAddCatalogue,
  onAddMine,
}: {
  existing: Existing | null;
  onClose: () => void;
  /** Open the library entry you already have. */
  onOpen: (id: string) => void;
  /** Add the catalogue product instead. */
  onAddCatalogue: (productId: string) => void;
  /** Go on adding your own. */
  onAddMine: () => void;
}) {
  const mine = existing?.kind === 'library' ? existing.entry : null;
  const product = existing?.kind === 'catalogue' ? existing.product : null;
  const where = mine ? (mine.archivedAt ? 'Archived' : ownershipLabel[mine.ownershipStatus]) : '';
  return (
    <Sheet visible={existing !== null} onClose={onClose}>
      {(close) =>
        mine || product ? (
          <View style={styles.body}>
            <Text style={styles.kicker}>
              {existing?.loose ? (mine ? 'YOU HAVE ONE LIKE IT' : 'IN THE CATALOGUE') : mine ? 'YOU ALREADY ADDED IT' : 'ALREADY IN THE CATALOGUE'}
            </Text>
            <Text style={styles.title} accessibilityRole="header">
              {mine ? (existing?.loose ? `Is it this one, in ${where}?` : `It’s in ${where}`) : 'Is it this one?'}
            </Text>
            <View style={styles.card} accessible accessibilityLabel={[mine?.brand ?? product?.brand, mine?.name ?? product?.name, mine?.variant].filter(Boolean).join(', ')}>
              <View style={styles.thumb}>
                <Bottle
                  uri={mine ? mine.imageUrl : (product?.imageUrl ?? null)}
                  own={mine?.ownPhoto ?? false}
                  category={mine?.category ?? product?.category ?? 'other'}
                  name={mine?.name ?? product?.name ?? ''}
                  scale={0.55}
                  photoHeight={64}
                />
              </View>
              <View style={styles.flex}>
                <Text style={styles.brand} numberOfLines={1}>
                  {mine?.brand ?? product?.brand}
                </Text>
                <Text style={styles.name} numberOfLines={2}>
                  {mine?.name ?? product?.name}
                </Text>
                {mine?.variant ? <Text style={styles.brand}>{mine.variant}</Text> : null}
              </View>
            </View>
            <Text style={styles.note}>
              {existing?.loose
                ? mine
                  ? 'It sounded like this one. If it’s a different product, add yours.'
                  : 'It sounded like this one. Adding it keeps ratings and reviews together.'
                : mine
                  ? 'Open it to change where it is, or add a second one, like a spare or another size.'
                  : 'Same brand and name. Adding this one keeps ratings and reviews together.'}
            </Text>
            <Button
              label={mine ? 'Open it' : 'Add this one'}
              onPress={() => close(() => (mine ? onOpen(mine.id) : product && onAddCatalogue(product.productId)))}
            />
            <View style={styles.second}>
              <TextAction label={existing?.loose ? 'No, it’s a different one' : mine ? 'Add another one' : 'No, add mine'} onPress={() => close(onAddMine)} />
            </View>
          </View>
        ) : null
      }
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
  kicker: { ...text.caption, fontFamily: fonts.semibold, letterSpacing: 1, color: colors.inkSoft },
  title: { ...text.subheading, color: colors.ink },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.rule,
    marginTop: space.xs,
  },
  thumb: { width: 64, height: 80, borderRadius: radius.md, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: space.sm },
  flex: { flex: 1 },
  brand: { ...text.caption, color: colors.inkSoft },
  name: { ...text.strong, color: colors.ink },
  note: { ...text.caption, color: colors.inkSoft, marginBottom: space.sm },
  second: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
});
