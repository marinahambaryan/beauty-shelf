import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { archiveLine } from '@/domain/archive';
import type { LibraryEntry } from '@/data/library';
import { useUpdateItem } from '@/data/mutations';
import {
  ARCHIVE_NOTE_MAX,
  ARCHIVE_REASONS,
  archivePatch,
  archiveReasonLabel,
  dateLabel,
  LENT_REMIND_DAYS,
  restorePatch,
  todayISO,
  type ArchiveReason,
  type ItemPatch,
} from '@/domain/library';
import { dismissCard, undismissCard, useDismissedCards } from '@/lib/dismissed-cards';
import { toAppError } from '@/lib/errors';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { Icon } from './icons';
import { Chips, Notice, TextField } from './ui';

const SOFT = 'rgba(255, 255, 255, 0.72)';
const plusDays = (days: number, from = new Date()) => todayISO(new Date(from.getTime() + days * 86_400_000));

/** Saves a patch to this entry; the product page starts fresh from the new version. */
function useSave(entry: LibraryEntry) {
  const update = useUpdateItem();
  return {
    save: (patch: ItemPatch) => update.mutate({ id: entry.id, version: entry.version, patch }),
    busy: update.isPending,
    error: update.isError ? toAppError(update.error).message : null,
  };
}

/**
 * Past its date (D37): the top of Yours becomes a black band with Toss it (archive as
 * expired) and Still using it (hide the band; Undo brings it back). Shares its id with
 * the Needs you card, so answering in one place answers both.
 */
export function ExpiredBand({ entry, bestBefore, daysLeft }: { entry: LibraryEntry; bestBefore: string; daysLeft: number }) {
  const dismissed = useDismissedCards();
  const { save, busy, error } = useSave(entry);
  const cardId = `expires:${entry.id}:${bestBefore}`;
  const ago = -daysLeft;
  const when = ago === 0 ? 'today' : ago < 14 ? `${ago} day${ago === 1 ? '' : 's'} ago` : ago < 60 ? `${Math.round(ago / 7)} weeks ago` : `${Math.round(ago / 30)} months ago`;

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
      {error ? <Notice>{error}</Notice> : null}
      <View style={styles.bandButtons}>
        <Pressable
          onPress={() => save(archivePatch('expired'))}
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
 * product Got it back / They can keep it. With no reason yet, it offers to add one.
 */
export function ArchivedPanel({ entry }: { entry: LibraryEntry }) {
  const { save, busy, error } = useSave(entry);
  const [picking, setPicking] = useState(!entry.archiveReason);
  const lent = entry.archiveReason === 'lent';

  return (
    <View style={styles.panel}>
      <View style={styles.panelHead}>
        <Icon name="archive" size={14} color="#626262" strokeWidth={2} />
        <Text style={styles.panelKicker}>ARCHIVED</Text>
      </View>
      <Text style={styles.panelTitle}>{archiveLine({ ...entry, archiveNote: null })}</Text>
      {lent && entry.remindOn ? <Text style={styles.panelSub}>{`We’ll remind you on ${dateLabel(entry.remindOn)}`}</Text> : null}
      {entry.archiveNote ? <Text style={styles.panelNote}>{entry.archiveNote}</Text> : null}
      {error ? <Notice>{error}</Notice> : null}

      {picking ? (
        <ReasonPicker
          entry={entry}
          onCancel={entry.archiveReason ? () => setPicking(false) : undefined}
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
                <PanelButton primary label="Got it back" onPress={() => save(restorePatch('owned'))} busy={busy} />
                <PanelButton
                  label="They can keep it"
                  onPress={() => save({ archive_reason: 'gave_away', lent_to: null, remind_on: null })}
                />
              </>
            ) : (
              <>
                <PanelButton label="Bring it back" onPress={() => save(restorePatch())} busy={busy} />
                {entry.archiveReason !== 'didnt_suit' ? (
                  <PanelButton primary label="Buy it again" onPress={() => save(restorePatch('wishlist'))} />
                ) : null}
              </>
            )}
          </View>
          <Pressable onPress={() => setPicking(true)} accessibilityRole="button" style={styles.changeReason}>
            <Text style={styles.changeReasonLabel}>Change reason or note</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

function PanelButton({ label, onPress, primary = false, busy = false }: { label: string; onPress: () => void; primary?: boolean; busy?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      style={({ pressed }) => [styles.pButton, primary ? styles.pPrimary : styles.pSecondary, pressed && styles.pressed]}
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
  onCancel?: () => void;
  busy: boolean;
}) {
  const [reason, setReason] = useState<ArchiveReason | null>(entry.archiveReason);
  const [note, setNote] = useState(entry.archiveNote ?? '');
  const [lentTo, setLentTo] = useState(entry.lentTo ?? '');
  const [remind, setRemind] = useState(entry.archiveReason === 'lent' ? Boolean(entry.remindOn) : true);
  const lent = reason === 'lent';
  const blocked = lent && !lentTo.trim();

  const submit = () => {
    const p = archivePatch(reason, {
      note,
      lentTo,
      remindOn: lent && remind ? (entry.remindOn ?? plusDays(LENT_REMIND_DAYS)) : null,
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
          <TextField label="Who has it?" value={lentTo} onChangeText={setLentTo} maxLength={60} autoCapitalize="words" />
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
      <TextField
        label={reason === 'other' ? 'What happened?' : 'Note (optional)'}
        placeholder={reason === 'other' ? 'In your own words' : 'A line for yourself'}
        value={note}
        onChangeText={setNote}
        maxLength={ARCHIVE_NOTE_MAX}
      />
      <View style={styles.panelButtons}>
        {onCancel ? <PanelButton label="Cancel" onPress={onCancel} /> : null}
        <PanelButton primary label={busy ? 'Saving…' : 'Save'} onPress={blocked ? () => undefined : submit} busy={busy || blocked} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  band: { borderRadius: 20, backgroundColor: colors.ink, padding: 18, gap: 4 },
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
  bandWhen: { fontFamily: fonts.regular, fontSize: 13, color: SOFT },
  bandTitle: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, color: colors.ground, marginTop: 6 },
  bandBody: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: SOFT },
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
  bandSecondaryLabel: { fontFamily: fonts.regular, fontSize: 15, color: colors.ground },
  quiet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: 14,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E5E3',
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  quietText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, color: '#626262' },
  quietUndo: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink, textDecorationLine: 'underline' },
  panel: { borderRadius: radius.lg, backgroundColor: '#EFEFED', padding: space.lg, gap: 4 },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  panelKicker: { fontFamily: fonts.semibold, fontSize: 12, letterSpacing: 1, color: '#626262' },
  panelTitle: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 23, color: colors.ink, marginTop: 2 },
  panelSub: { fontFamily: fonts.regular, fontSize: 13, color: '#626262' },
  panelNote: { fontFamily: fonts.hand, fontSize: 22, lineHeight: 26, color: colors.ink, transform: [{ rotate: '-1.5deg' }], marginTop: 4 },
  panelButtons: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  pButton: { flex: 1, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  pPrimary: { backgroundColor: colors.ink },
  pSecondary: { borderWidth: 1.5, borderColor: colors.ink },
  pLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  pLabelPrimary: { color: colors.ground },
  changeReason: { alignSelf: 'center', minHeight: 40, justifyContent: 'center' },
  changeReasonLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.ink, textDecorationLine: 'underline' },
  picker: { gap: space.md, marginTop: space.md },
  pickerTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  remind: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: '#9A9A97', alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  remindLabel: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.ink },
});
