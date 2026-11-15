import { whenLabel } from './events';
import { archiveReasonLabel, type ArchiveReason } from './library';

/** One line about an archived product: how it ended, when, and your note (D37). */
export function archiveLine(
  e: { archiveReason: ArchiveReason | null; archivedAt: string | null; archiveNote: string | null; lentTo: string | null },
  now: Date = new Date(),
): string {
  const when = e.archivedAt ? whenLabel(e.archivedAt, now) : '';
  const why =
    e.archiveReason === 'lent' ? `Lent${e.lentTo ? ` to ${e.lentTo}` : ''}` : e.archiveReason ? archiveReasonLabel[e.archiveReason] : 'Archived';
  return [why, when, e.archiveNote ? `“${e.archiveNote}”` : null].filter(Boolean).join(' · ');
}
