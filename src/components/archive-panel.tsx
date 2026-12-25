import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { archivedTitle } from '@/domain/archive';
import type { LibraryEntry } from '@/data/library';
import { useUpdateItem } from '@/data/mutations';
import {
  ARCHIVE_NOTE_MAX,
  ARCHIVE_REASONS,
  archivePatch,
  archiveReasonLabel,
  dateLabel,
  LENT_REMIND_DAYS,
  lentReminder,
  newOnePatch,
  remindsAhead,
  restorePatch,
  todayISO,
  type ArchiveReason,
  type ItemPatch,
  monthsIn,
} from '@/domain/library';
import { dismissCard, undismissCard, useDismissedCards } from '@/lib/dismissed-cards';
import { changedElsewhere, toAppError } from '@/lib/errors';
import { showToast } from '@/lib/toast';
import { colors, fonts, radius, space, stone, text } from '@/theme/tokens';
import { Icon } from './icons';
import { Chips, Notice, TextField } from './ui';
import { Text } from './text';

const plusDays = (days: number, from = new Date()) => todayISO(new Date(from.getTime() + days * 86_400_000));

/**
 * Saves a patch to this entry; the product page starts fresh from the new version. `ready` is
 * the page's word that nothing typed on it would be lost by that (it tells you when it would).
 */
function useSave(entry: LibraryEntry, ready: () => boolean) {
  const update = useUpdateItem();
  return {
    /** `done` is said over the page: this panel is gone once the product has come back. */
    save: (patch: ItemPatch, done?: string) => {
      if (!ready()) return;
      update.mutateAsync({ id: entry.id, version: entry.version, patch }).then(
        () => (done ? showToast(done) : undefined),
        // The page starts fresh from the newer version, and this panel's own message would go with it.
        (e) => (changedElsewhere(e) ? showToast(toAppError(e).message) : undefined),
      );
    },
    busy: update.isPending,
    error: update.isError ? toAppError(update.error).message : null,
  };
}

/**
 * Past its date (D37): the top of Yours becomes a black band with Toss it (archive as
 * expired) and Still using it (hide the band; Undo brings it back). Shares its id with
 * the Needs you card, so answering in one place answers both.
 */
export function ExpiredBand({
  entry,
  bestBefore,
  daysLeft,
  onToss,
  busy,
}: {
  entry: LibraryEntry;
  bestBefore: string;
  daysLeft: number;
  /** The page archives it, and remembers its place on the shelf for Bring it back. */
  onToss: () => void;
  busy: boolean;
}) {
  const dismissed = useDismissedCards();
  const cardId = `expires:${entry.id}:${bestBefore}`;
  const ago = -daysLeft;
  const when = ago === 0 ? 'today' : ago < 14 ? `${ago} day${ago === 1 ? '' : 's'} ago` : ago < 60 ? `${Math.round(ago / 7)} weeks ago` : `${monthsIn(ago)} months ago`;

  if (dismissed.has(cardId)) {
    return (
      <View style={styles.quiet}>
        <View style={styles.dot} />
        <Text style={styles.quietText}>{`Past its date since ${dateLabel(bestBefore)} · you’re still using it`}</Text>
        <Pressable onPress={() => undismissCard(cardId)} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.quietUndo}>Undo</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={styles.band} accessibilityRole="alert">
      <View style={styles.bandHead}>
        <Text style={styles.expiredTag}>EXPIRED</Text>
        <Text style={styles.bandWhen}>{`${when} · ${dateLabel(bestBefore)}`}</Text>
      </View>
      <Text style={styles.bandTitle}>Past its date</Text>
      <Text style={styles.bandBody}>Old products can lose strength or irritate skin. Toss it, or keep going if it still seems fine.</Text>
      <View style={styles.bandButtons}>
        <Pressable
          onPress={onToss}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={`Toss ${entry.name}: archive it as expired`}
          style={({ pressed }) => [styles.bandPrimary, pressed && styles.pressed]}
        >
          {busy ? <ActivityIndicator color={colors.ink} /> : <Text style={styles.bandPrimaryLabel}>Toss it</Text>}
        </Pressable>
        <Pressable
          onPress={() => dismissCard(cardId)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.bandSecondary, pressed && styles.pressed]}
        >
          <Text style={styles.bandSecondaryLabel}>Still using it</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * What an archived product shows at the top of Yours: ARCHIVED, why and when, your note
 * in handwriting, and the actions that fit — Bring it back / Buy it again, or for a lent
 * product Got it back / They can keep it. With no reason yet, a link under them adds one.
 */
export function ArchivedPanel({
  entry,
  ready,
  onBringBack,
  bringing,
}: {
  entry: LibraryEntry;
  ready: () => boolean;
  /** The page brings it back: to its place on the shelf too, if it was archived just now. */
  onBringBack: () => void;
  bringing: boolean;
}) {
  const { save, busy: saving, error } = useSave(entry, ready);
  const busy = saving || bringing;
  const [picking, setPicking] = useState(false);
  const lent = entry.archiveReason === 'lent';

  return (
    // White while you answer: the choices and the field's label are drawn for a white page.
    <View style={[styles.panel, picking && styles.panelOpen]}>
      <View style={styles.panelHead}>
        <Icon name="archive" size={14} color={colors.inkSoft} strokeWidth={2} />
        <Text style={styles.panelKicker}>ARCHIVED</Text>
      </View>
      <Text style={styles.panelTitle}>{archivedTitle(entry)}</Text>
      {lent && remindsAhead(entry.remindOn) ? <Text style={styles.panelSub}>{`We’ll remind you on ${dateLabel(entry.remindOn!)}`}</Text> : null}
      {entry.archiveNote ? <Text style={styles.panelNote}>{entry.archiveNote}</Text> : null}
      {error ? <Notice>{error}</Notice> : null}

      {picking ? (
        <ReasonPicker
          entry={entry}
          onCancel={() => setPicking(false)}
          onSave={(patch) => {
            save(patch);
          }}
          busy={busy}
        />
      ) : (
        <>
          <View style={styles.panelButtons}>
            {lent ? (
              <>
                <PanelButton primary label="Got it back" onPress={() => save(restorePatch('owned'), 'Back in Have')} busy={busy} />
                <PanelButton
                  label="They can keep it"
                  onPress={() => save({ archive_reason: 'gave_away', lent_to: null, remind_on: null })}
                  busy={busy}
                />
              </>
            ) : (
              <>
                <PanelButton label="Bring it back" onPress={onBringBack} busy={busy} />
                {entry.archiveReason !== 'didnt_suit' ? (
                  <PanelButton primary label="Buy it again" onPress={() => save({ ...restorePatch('wishlist'), ...newOnePatch }, 'Moved to Want')} busy={busy} />
                ) : null}
              </>
            )}
          </View>
          <Pressable onPress={() => setPicking(true)} accessibilityRole="button" style={styles.changeReason}>
            <Text style={styles.changeReasonLabel}>{entry.archiveReason ? 'Change reason or note' : 'Add a reason'}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

function PanelButton({
  label,
  onPress,
  primary = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  /** Saving, or something is still missing: it can't be tapped, and looks it. */
  busy?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: busy }}
      style={({ pressed }) => [styles.pButton, primary ? styles.pPrimary : styles.pSecondary, pressed && styles.pressed, busy && styles.dim]}
    >
      <Text style={[styles.pLabel, primary && styles.pLabelPrimary]}>{label}</Text>
    </Pressable>
  );
}

/** Why it was archived: one chip, a short note, and for a lent product who has it. */
function ReasonPicker({
  entry,
  onSave,
  onCancel,
  busy,
}: {
  entry: LibraryEntry;
  onSave: (patch: ItemPatch) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const [reason, setReason] = useState<ArchiveReason | null>(entry.archiveReason);
  const [note, setNote] = useState(entry.archiveNote ?? '');
  const [lentTo, setLentTo] = useState(entry.lentTo ?? '');
  const [remind, setRemind] = useState(entry.archiveReason === 'lent' ? remindsAhead(entry.remindOn) : true);
  const lent = reason === 'lent';
  const blocked = lent && !lentTo.trim();

  const submit = () => {
    const p = archivePatch(reason, {
      note,
      lentTo,
      remindOn: lent ? lentReminder(entry.remindOn, remind, plusDays(LENT_REMIND_DAYS)) : null,
    });
    // Keep when it was archived; only the reason and its details change.
    const { archived_at: _ignored, ...rest } = p;
    onSave(rest);
  };

  return (
    <View style={styles.picker}>
      <Text style={styles.pickerTitle}>{entry.archiveReason ? 'Why did you archive it?' : 'Add a reason? It’s optional.'}</Text>
      <Chips
        options={ARCHIVE_REASONS.map((r) => ({ value: r, label: archiveReasonLabel[r] }))}
        value={reason}
        onChange={setReason}
        onClear={() => setReason(null)}
        accessibilityLabel="Why it was archived"
      />
      {lent ? (
        <>
          <TextField label="Who has it?" autoCorrect={false} value={lentTo} onChangeText={setLentTo} maxLength={60} autoCapitalize="words" />
          <Pressable
            onPress={() => setRemind((r) => !r)}
            accessibilityRole="switch"
            accessibilityState={{ checked: remind }}
            style={styles.remind}
          >
            <View style={[styles.check, remind && styles.checkOn]}>{remind ? <Icon name="check" size={14} color={colors.ground} strokeWidth={3} /> : null}</View>
            <Text style={styles.remindLabel}>Remind me to ask for it back in a month</Text>
          </Pressable>
        </>
      ) : null}
      {blocked ? <Text style={styles.panelSub}>Add who has it to save.</Text> : null}
      <TextField
        label={reason === 'other' ? 'What happened?' : 'Note (optional)'}
        placeholder={reason === 'other' ? 'In your own words' : 'A line for yourself'}
        value={note}
        onChangeText={setNote}
        maxLength={ARCHIVE_NOTE_MAX}
      />
      <View style={styles.panelButtons}>
        <PanelButton label="Cancel" onPress={onCancel} busy={busy} />
        <PanelButton primary label={busy ? 'Saving…' : 'Save'} onPress={submit} busy={busy || blocked} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  dim: { opacity: 0.4 },
  band: { borderRadius: radius.card, backgroundColor: colors.ink, padding: 18, gap: 4 },
  bandHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  expiredTag: {
    fontFamily: fonts.extrabold,
    fontSize: 11,
    letterSpacing: 1.1,
    color: colors.ink,
    backgroundColor: colors.ground,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    overflow: 'hidden',
  },
  bandWhen: { ...text.caption, color: colors.onInkSoft },
  bandTitle: { ...text.subheading, color: colors.ground, marginTop: 6 },
  bandBody: { ...text.bodySm, color: colors.onInkSoft },
  bandButtons: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  bandPrimary: { flex: 1, height: 46, borderRadius: 23, backgroundColor: colors.ground, alignItems: 'center', justifyContent: 'center' },
  bandPrimaryLabel: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  bandSecondary: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bandSecondaryLabel: { ...text.body, color: colors.ground },
  quiet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: 14,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  quietText: { flex: 1, ...text.caption, color: colors.inkSoft },
  quietUndo: { ...text.caption, color: colors.ink, textDecorationLine: 'underline' },
  panel: { borderRadius: radius.lg, backgroundColor: colors.rule, padding: space.lg, gap: 4 },
  panelOpen: { backgroundColor: colors.ground, borderWidth: 1, borderColor: colors.border, padding: space.lg - 1 },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  panelKicker: { ...text.kicker, color: colors.inkSoft },
  panelTitle: { ...text.section, color: colors.ink, marginTop: 2 },
  panelSub: { ...text.caption, color: colors.inkSoft },
  panelNote: { fontFamily: fonts.hand, fontSize: 22, lineHeight: 26, color: colors.ink, paddingRight: 8, transform: [{ rotate: '-1.5deg' }], marginTop: 4 },
  panelButtons: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  pButton: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  pPrimary: { backgroundColor: colors.ink },
  pSecondary: { borderWidth: 1.5, borderColor: colors.ink },
  pLabel: { ...text.strong, color: colors.ink },
  pLabelPrimary: { color: colors.ground },
  changeReason: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  changeReasonLabel: { ...text.caption, color: colors.ink, textDecorationLine: 'underline' },
  picker: { gap: space.md, marginTop: space.md },
  pickerTitle: { ...text.strong, color: colors.ink },
  remind: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: stone[500], alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  remindLabel: { flex: 1, ...text.bodySm, color: colors.ink },
});
