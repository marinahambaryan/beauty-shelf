import type { Database } from '@/data/database.types';
import { archiveReasonLabel, isArchiveReason, ownershipLabel, type OwnershipStatus } from '@/domain/library';

export type ProductEventType = Database['public']['Enums']['product_event_type'];

export type ProductEvent = {
  id: string;
  libraryItemId: string;
  type: ProductEventType;
  from: OwnershipStatus | null;
  to: OwnershipStatus | null;
  /** ISO timestamp. */
  at: string;
  /** Archived: why, and who has it when lent (D37). */
  reason?: string | null;
  lentTo?: string | null;
};

const place = (s: OwnershipStatus | null) => (s ? ownershipLabel[s] : 'your library');

/** One event split around the product's name, so the name can be set in bold. */
export type EventParts = { before: string; product: string; after: string };

export function eventParts(e: Pick<ProductEvent, 'type' | 'from' | 'to' | 'reason' | 'lentTo'>, name: string): EventParts {
  switch (e.type) {
    case 'added':
      return { before: 'Added ', product: name, after: ` to ${place(e.to)}` };
    case 'finished':
      return { before: 'Used up ', product: name, after: '' };
    case 'repurchased':
      return { before: 'Bought ', product: name, after: ' again' };
    case 'purchased':
      return { before: 'Bought ', product: name, after: '' };
    case 'opened':
      return { before: 'Opened ', product: name, after: '' };
    case 'status_changed':
      return { before: 'Moved ', product: name, after: ` from ${place(e.from)} to ${place(e.to)}` };
    case 'archived':
      if (e.reason === 'lent') return { before: 'Lent ', product: name, after: e.lentTo ? ` to ${e.lentTo}` : '' };
      return {
        before: 'Archived ',
        product: name,
        after: isArchiveReason(e.reason) ? ` · ${archiveReasonLabel[e.reason].toLowerCase()}` : '',
      };
    case 'restored':
      return { before: 'Brought back ', product: name, after: '' };
    case 'catalogued':
      return { before: '', product: name, after: ' joined the catalogue' };
    case 'listed':
      return { before: 'Put ', product: name, after: ' on your list' };
    case 'unlisted':
      return { before: 'Took ', product: name, after: ' off your list' };
  }
}

/** One line of recent activity, in the app's words: "Moved Rose Balm from Want to Have". */
export function describeEvent(e: Pick<ProductEvent, 'type' | 'from' | 'to' | 'reason' | 'lentTo'>, name: string): string {
  const p = eventParts(e, name);
  return p.before + p.product + p.after;
}

const DAY = 24 * 60 * 60 * 1000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** When, as people say it: "today", "yesterday", "3 days ago", then a date ("4 Nov"). */
export function whenLabel(at: string, now: Date = new Date()): string {
  const then = new Date(at);
  const days = Math.round((startOfDay(now) - startOfDay(then)) / DAY);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  const sameYear = then.getFullYear() === now.getFullYear();
  return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

export type DiaryEntry = EventParts & {
  id: string;
  libraryItemId: string;
  type: ProductEventType;
  /** "9:40" today and yesterday, "Mon" this week, then a date ("2 Nov"). */
  time: string;
  /** The whole line with its day, for screen readers. */
  label: string;
};
export type DiaryGroup = { key: 'today' | 'yesterday' | 'week' | 'earlier'; title: string; entries: DiaryEntry[] };

const GROUP_TITLES: Record<DiaryGroup['key'], string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  week: 'This week',
  earlier: 'Earlier',
};

/**
 * The diary: your events, newest first, under Today, Yesterday, This week and Earlier.
 * Events for products no longer in your library are left out. Empty groups are dropped.
 */
export function diaryGroups(
  events: readonly ProductEvent[],
  names: ReadonlyMap<string, string>,
  now: Date = new Date(),
): DiaryGroup[] {
  const groups = new Map<DiaryGroup['key'], DiaryEntry[]>();
  const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at));
  for (const e of sorted) {
    const name = names.get(e.libraryItemId);
    if (!name) continue;
    const then = new Date(e.at);
    const days = Math.round((startOfDay(now) - startOfDay(then)) / DAY);
    const key: DiaryGroup['key'] = days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? 'week' : 'earlier';
    const time =
      key === 'today' || key === 'yesterday'
        ? `${then.getHours()}:${String(then.getMinutes()).padStart(2, '0')}`
        : key === 'week'
          ? then.toLocaleDateString('en-GB', { weekday: 'short' })
          : whenLabel(e.at, now);
    const parts = eventParts(e, name);
    const line = parts.before + parts.product + parts.after;
    const entry: DiaryEntry = {
      ...parts,
      id: e.id,
      libraryItemId: e.libraryItemId,
      type: e.type,
      time,
      label: `${line}, ${key === 'today' || key === 'yesterday' ? `${GROUP_TITLES[key].toLowerCase()} at ${time}` : key === 'week' ? whenLabel(e.at, now) : time}`,
    };
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return (['today', 'yesterday', 'week', 'earlier'] as const).flatMap((key) => {
    const entries = groups.get(key);
    return entries ? [{ key, title: GROUP_TITLES[key], entries }] : [];
  });
}
