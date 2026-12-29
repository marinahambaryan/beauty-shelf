import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DiaryEntry, DiaryGroup, ProductEventType } from '@/domain/events';
import { colors, fonts, space, stone, text } from '@/theme/tokens';
import { EmptyWords } from './empty-shelf';
import { Icon, type IconName } from './icons';
import { ProductPhoto } from './product-photo';
import { openItem } from './ProductRow';
import { Bottle } from './shelf';
import { Text } from './text';

/** The wireframe's icons: + added, open jar opened, empty jar used up (D58), arrow moved. */
const ICON: Record<ProductEventType, IconName> = {
  added: 'plus',
  finished: 'empties',
  repurchased: 'repeat',
  purchased: 'check',
  opened: 'jar',
  status_changed: 'arrowRight',
  archived: 'archive',
  restored: 'repeat',
  catalogued: 'star',
  listed: 'plus',
  unlisted: 'minus',
};

const TILE = { w: 44, h: 52 };

/**
 * History, called Diary in the code (D130): everything you did, newest first, month by month. Each row is the product's picture with what happened as a badge, a few grey words
 * and the short name; the same thing done to several products on one day folds into one row
 * that opens to show them (D48).
 */
export function Diary({ groups }: { groups: DiaryGroup[] }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (!groups.length) {
    return (
      <View style={styles.empty}>
        <EmptyWords title="Nothing in your history yet" body="When you add, open or use up a product, it’s written down here." />
      </View>
    );
  }
  return (
    <View style={styles.groups}>
      {groups.map((g) => (
        <View key={g.key}>
          <Text style={styles.groupTitle} accessibilityRole="header">
            {g.title}
          </Text>
          {g.rows.map((r) => {
            if (r.kind === 'one') return <EntryRow key={r.entry.id} entry={r.entry} />;
            const expanded = open.has(r.id);
            const shown = r.entries.slice(0, 3);
            return (
              <View key={r.id}>
                <Pressable
                  onPress={() => toggle(r.id)}
                  accessibilityRole="button"
                  accessibilityLabel={r.label}
                  accessibilityState={{ expanded }}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                >
                  <View style={styles.stack} accessible={false} importantForAccessibility="no-hide-descendants">
                    {shown.map((e, i) => (
                      <View key={e.id} style={[styles.stacked, i > 0 && styles.overlap, { zIndex: shown.length - i }]}>
                        <Picture entry={e} type={i === 0 ? r.type : null} />
                      </View>
                    ))}
                  </View>
                  <View style={styles.words}>
                    <Text style={styles.verb} numberOfLines={1}>
                      {r.verb}
                    </Text>
                    <Text style={styles.name}>{`${r.entries.length} products`}</Text>
                  </View>
                  {r.time ? <Text style={styles.time}>{r.time}</Text> : null}
                  <View style={expanded ? styles.chevronOpen : undefined}>
                    <Icon name="chevronRight" size={16} strokeWidth={2} color={stone[500]} />
                  </View>
                </Pressable>
                {expanded ? (
                  <View style={styles.folded}>
                    {r.entries.map((e) => (
                      <EntryRow key={e.id} entry={e} />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** One line of the Diary; Profile shows the latest three. */
export function EntryRow({ entry: e }: { entry: DiaryEntry }) {
  return (
    <Pressable
      onPress={() => openItem(e.libraryItemId)}
      accessibilityRole="button"
      accessibilityLabel={e.label}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View accessible={false} importantForAccessibility="no-hide-descendants">
        <Picture entry={e} type={e.type} />
      </View>
      <View style={styles.words}>
        <Text style={styles.verb} numberOfLines={1}>
          {e.verb}
        </Text>
        <Text style={styles.name} numberOfLines={1}>
          {e.short}
        </Text>
      </View>
      {e.time ? <Text style={styles.time}>{e.time}</Text> : null}
    </Pressable>
  );
}

/** The product on a small white tile, with what happened as a black badge on its corner. */
function Picture({ entry: e, type }: { entry: DiaryEntry; type: ProductEventType | null }) {
  return (
    <View style={styles.tile}>
      <View style={styles.tileClip}>
        {e.imageUrl ? (
          <ProductPhoto uri={e.imageUrl} style={styles.photo} fallback={<Bottle uri={null} category={e.category} name={e.short} scale={0.42} />} />
        ) : (
          <Bottle uri={null} category={e.category} name={e.short} scale={0.42} />
        )}
      </View>
      {type ? (
        <View style={styles.badge}>
          <Icon name={ICON[type]} size={12} strokeWidth={2.2} color={colors.ground} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { gap: 14 },
  groupTitle: { ...text.section, color: colors.ink, marginBottom: 2 },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderBottomWidth: 1,
    borderColor: colors.rule,
    paddingVertical: space.sm,
  },
  words: { flex: 1, minWidth: 0 },
  verb: { ...text.small, color: colors.inkSoft },
  name: { ...text.strong, fontFamily: fonts.semibold, color: colors.ink },
  time: { ...text.small, color: colors.inkSoft },
  tile: { width: TILE.w, height: TILE.h },
  tileClip: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.ground,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 4,
  },
  photo: { position: 'absolute', top: 3, left: 3, right: 3, bottom: 3 },
  badge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.ink,
    borderWidth: 2,
    borderColor: colors.ground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stack: { flexDirection: 'row' },
  stacked: {},
  overlap: { marginLeft: -24 },
  chevronOpen: { transform: [{ rotate: '90deg' }] },
  folded: { paddingLeft: 14, backgroundColor: colors.wash },
  empty: { paddingTop: space.sm },
  pressed: { opacity: 0.5 },
});
