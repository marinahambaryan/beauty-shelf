import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { LibraryEntry } from '@/data/library';
import { useEmpties, useShelf } from '@/data/queries';
import { lastedLabel } from '@/domain/empties';
import { dateLabel, expiresOn, todayISO } from '@/domain/library';
import { bottlesOf } from '@/domain/my-shelf';
import { colors, fonts, radius, space, stone, text } from '@/theme/tokens';
import type { Bottling } from './bottle-actions';
import { Icon, type IconName } from './icons';
import { NoteSheet } from './note-sheet';
import { Text, TEXT_GROWS_LITTLE } from './text';
import { Button } from './ui';

const day = (iso: string) => {
  const label = dateLabel(iso.slice(0, 10));
  // This year goes without saying.
  return label.replace(` ${todayISO().slice(0, 4)}`, '');
};
const monthOf = (iso: string) => dateLabel(iso).split(' ').slice(1).join(' ');

/**
 * What you have of one product, from what's next to what's gone (D127): buying it again, spares
 * in the drawer, the ones you're using, and the ones you used up. Each has the one thing you'd
 * do with it.
 *
 * `ready`: false while there are changes on the page that aren't saved.
 */
export function BottleTimeline({ entry, bottles: b, ready, onShow }: { entry: LibraryEntry; bottles: Bottling; ready: () => boolean; onShow: (id: string) => void }) {
  const { empties } = useEmpties();
  const { shelf } = useShelf();
  const [noteOpen, setNoteOpen] = useState(false);
  const { all, open, spares, wanted, never } = bottlesOf(b.entries, entry, b.routine);
  const ids = new Set(all.map((e) => e.id));
  const gone = empties.filter((e) => ids.has(e.entry.id));
  const had = open.length + spares.length + gone.length > 0;
  const act = (run: () => unknown) => () => {
    if (ready()) void run();
  };

  // The one that stands in the routine, else the one on this page while you're using it.
  const pinned = all.find((e) => b.routine.has(e.id));
  const pinnable = pinned ?? open.find((e) => e.id === entry.id) ?? open[0];
  const note = pinned ? (shelf?.items.find((i) => i.libraryItemId === pinned.id)?.note ?? null) : null;
  const last = gone[0];

  return (
    <View style={styles.wrap}>
      {pinnable ? (
        <View style={styles.routine}>
          {pinned ? (
            <Pressable
              onPress={() => setNoteOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={note ? `Routine note: ${note}. Edit` : 'Add a routine note'}
              hitSlop={8}
              style={({ pressed }) => [styles.note, pressed && styles.pressed]}
            >
              <Text style={[styles.hand, !note && styles.handEmpty]} numberOfLines={2}>
                {note ?? 'add a routine note'}
              </Text>
              <Icon name="edit" size={14} color={colors.inkSoft} />
            </Pressable>
          ) : (
            <View style={styles.flex} />
          )}
          <Pressable
            onPress={act(() => (pinned ? b.takeOutOfRoutine(pinned) : b.addToRoutine(pinnable)))}
            disabled={b.busy}
            accessibilityRole="button"
            accessibilityLabel={pinned ? 'In your routine. Take it out' : 'Add to your routine'}
            hitSlop={6}
            style={({ pressed }) => [styles.chip, pinned && styles.chipOn, (pressed || b.busy) && styles.pressed]}
          >
            <Icon name="pin" size={14} color={pinned ? colors.ground : colors.ink} />
            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.chipLabel, pinned && styles.onInk]}>
              {pinned ? 'In routine' : 'Add to routine'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <View>
        {wanted ? (
          <Step icon="want" title="In Want" sub={had ? 'You’d like another one' : 'On your list to buy'} action="Take out" onAction={act(() => b.takeOutOfWant(entry))} busy={b.busy} last={!had} />
        ) : never ? (
          <Step icon="never" title="Don’t buy again" sub="Search reminds you" action="Change" onAction={act(() => b.askBuyAgain(entry))} busy={b.busy} />
        ) : (
          <Step
            icon="want"
            dashed
            title="Buy again"
            sub="Not in Want"
            action="Add to Want"
            onAction={act(() => b.addToWant(entry))}
            onPress={act(() => b.askBuyAgain(entry))}
            busy={b.busy}
          />
        )}
        {had ? (
          <>
            <Step
              icon="drawer"
              title={spares.length ? `${spares.length} ${spares.length === 1 ? 'spare' : 'spares'}` : 'No spares'}
              sub={spares.length ? 'In the drawer, not opened yet' : 'The drawer is empty'}
              action={spares.length ? 'Open it' : undefined}
              onAction={act(() => spares[0] && b.openSpare(spares[0]))}
              onPress={spares[0] && spares[0].id !== entry.id ? () => onShow(spares[0]!.id) : undefined}
              busy={b.busy}
              last={!open.length && !gone.length}
            />
            {open.map((e, i) => {
              const until = expiresOn(e.openedOn, e.lastsMonths, e.packExpiresOn);
              return (
                <Step
                  key={e.id}
                  icon="have"
                  solid
                  title={i === 0 ? 'Using now' : 'Also open'}
                  sub={[e.openedOn ? `Since ${day(e.openedOn)}` : 'No opening date', until ? `until ${monthOf(until)}` : null].filter(Boolean).join(' · ')}
                  action="Used up"
                  onAction={act(() => b.usedUp(e))}
                  onPress={e.id !== entry.id ? () => onShow(e.id) : undefined}
                  busy={b.busy}
                  last={i === open.length - 1 && !gone.length}
                />
              );
            })}
            {gone.length && last ? (
              <Step
                icon="empties"
                title={`${gone.length} ${gone.length === 1 ? 'empty' : 'empties'}`}
                sub={
                  [last.usedUpOn ? `${gone.length > 1 ? 'Last on ' : ''}${day(last.usedUpOn)}` : null, last.days ? `lasted ${lastedLabel(last.days)}` : null].filter(Boolean).join(', ') ||
                  'No date'
                }
                action="See"
                onAction={() => router.push({ pathname: '/empties', params: { of: entry.id } })}
                last
              />
            ) : null}
          </>
        ) : null}
      </View>

      {had ? (
        <Pressable
          onPress={act(() => b.gotAnother(entry))}
          disabled={b.busy}
          accessibilityRole="button"
          style={({ pressed }) => [styles.another, (pressed || b.busy) && styles.pressed]}
        >
          <Icon name="plus" size={18} strokeWidth={2} />
          <Text style={styles.anotherLabel}>I got another one</Text>
        </Pressable>
      ) : wanted ? (
        <Button label="Got it" onPress={act(() => b.gotIt(entry))} disabled={b.busy} accessibilityHint="Moves it to Have" />
      ) : null}

      <NoteSheet
        product={noteOpen && pinned ? { name: pinned.name, note } : null}
        onClose={() => setNoteOpen(false)}
        onSave={(n) => pinned && void b.setRoutineNote(pinned, n)}
      />
    </View>
  );
}

function Step({
  icon,
  title,
  sub,
  action,
  onAction,
  onPress,
  solid = false,
  dashed = false,
  last = false,
  busy = false,
}: {
  icon: IconName;
  title: string;
  sub: string;
  action?: string;
  onAction?: () => void;
  /** The words lead somewhere too: that one's own dates, or the other answers. */
  onPress?: () => void;
  /** The one you're using. */
  solid?: boolean;
  /** Not there yet. */
  dashed?: boolean;
  /** No line down to the next one. */
  last?: boolean;
  busy?: boolean;
}) {
  return (
    <View style={styles.step}>
      {last ? null : <View style={styles.line} />}
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessible
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={`${title}. ${sub}`}
        style={({ pressed }) => [styles.words, pressed && styles.pressed]}
      >
        <View style={[styles.circle, solid && styles.solid, dashed && styles.dashed]}>
          <Icon name={icon} size={18} color={solid ? colors.ground : colors.ink} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.stepTitle}>{title}</Text>
          <Text style={styles.stepSub}>{sub}</Text>
        </View>
      </Pressable>
      {action ? (
        <Pressable
          onPress={onAction}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={`${action}. ${title}`}
          style={({ pressed }) => [styles.action, (pressed || busy) && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.actionLabel}>
            {action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const CIRCLE = 40;
const STEP = 70;
const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wrap: { gap: space.lg, marginTop: -space.sm },
  routine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 36 },
  note: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  // Handwriting draws a little past its measured width: room for the last letter.
  hand: { flexShrink: 1, paddingRight: 6, fontFamily: fonts.hand, fontSize: 24, lineHeight: 26, color: colors.inkHand },
  handEmpty: { color: colors.inkMuted },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: radius.full, borderWidth: 1.5, borderColor: colors.ink },
  chipOn: { backgroundColor: colors.ink },
  chipLabel: { ...text.strongSm, color: colors.ink },
  onInk: { color: colors.ground },
  step: { minHeight: STEP, flexDirection: 'row', alignItems: 'center', gap: space.md },
  // From this circle down to the next, whatever the height of the words.
  line: { position: 'absolute', left: CIRCLE / 2 - 0.5, top: '50%', height: '100%', width: 1, backgroundColor: stone[400] },
  words: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14 },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.ground, alignItems: 'center', justifyContent: 'center' },
  solid: { backgroundColor: colors.ink },
  dashed: { borderStyle: 'dashed' },
  stepTitle: { ...text.strong, color: colors.ink },
  stepSub: { ...text.caption, color: colors.inkSoft },
  action: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: 22, borderWidth: 1.5, borderColor: colors.ink, justifyContent: 'center' },
  actionLabel: { ...text.strongSm, color: colors.ink },
  another: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, minHeight: 50, borderRadius: radius.full, borderWidth: 1.5, borderColor: colors.ink },
  anotherLabel: { ...text.strong, color: colors.ink },
  pressed: { opacity: 0.55 },
});
