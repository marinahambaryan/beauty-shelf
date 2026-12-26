import type { Database } from '@/data/database.types';
import { shortName } from '@/domain/attention';
import { archiveReasonLabel, isArchiveReason, ownershipLabel, type OwnershipStatus, type ProductCategory } from '@/domain/library';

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
  /** Opened: the day it was opened, which can be before the day you said so. */
  openedOn?: string | null;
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
      return { before: '', product: name, after: ' is now public' };
    case 'listed':
      return { before: 'Added ', product: name, after: ' to Want' };
    case 'unlisted':
      return { before: 'Took ', product: name, after: ' out of Want' };
  }
}

/**
 * What happened, in a few words, for the small grey line above the product's short name in
 * the Diary (D48): "Opened", "Added to Have", "Lent to Ana", "Archived · expired".
 */
export function eventVerb(e: Pick<ProductEvent, 'type' | 'from' | 'to' | 'reason' | 'lentTo'>): string {
  switch (e.type) {
    case 'added':
      return `Added to ${place(e.to)}`;
    case 'finished':
      return 'Used up';
    case 'repurchased':
      return 'Bought again';
    case 'purchased':
      return 'Bought';
    case 'opened':
      return 'Opened';
    case 'status_changed':
      return `Now in ${place(e.to)}`;
    case 'archived':
      if (e.reason === 'lent') return e.lentTo ? `Lent to ${e.lentTo}` : 'Lent';
      return isArchiveReason(e.reason) ? `Archived · ${archiveReasonLabel[e.reason].toLowerCase()}` : 'Archived';
    case 'restored':
      return 'Brought back';
    case 'catalogued':
      return 'Now public';
    case 'listed':
      return 'Added to Want';
    case 'unlisted':
      return 'Out of Want';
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
  /** "Today", "Yesterday", then a date ("2 Nov"). */
  time: string;
  /** The whole line with its day, for screen readers. */
  label: string;
  /** "Opened", "Added to Have" (eventVerb). */
  verb: string;
  /** The product's short name, for one line (shortName). */
  short: string;
  imageUrl: string | null;
  category: ProductCategory;
  /** The local day it happened on, "2026-11-12", to fold same-day rows. */
  day: string;
};
/**
 * A Diary row: one event, or the same thing done to several products on the same day,
 * folded into one ("Added to Have · 3 products") that opens to show them (D48).
 */
export type DiaryRow =
  | { kind: 'one'; entry: DiaryEntry }
  | { kind: 'many'; id: string; verb: string; type: ProductEventType; time: string; label: string; entries: DiaryEntry[] };
/** One month: "2026-12", titled "December", or "December 2025" when it isn't this year's. */
export type DiaryGroup = { key: string; title: string; entries: DiaryEntry[]; rows: DiaryRow[] };
/** What the Diary needs to know about a product: its name, and its picture when it has one. */
export type DiaryProduct = {
  name: string;
  /** ", Hope" when you have it in two shades (whichShade). */
  shade?: string;
  imageUrl?: string | null;
  category?: ProductCategory;
};

/** "December", or "December 2025" when it isn't this year's. `month` is "2026-12". */
export function monthTitle(month: string, now: Date = new Date()): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', ...(y === now.getFullYear() ? {} : { year: 'numeric' }) });
}

/**
 * The diary: your events, newest first, month by month. Events for products no longer in your
 * library are left out. `lasted`: how long a used-up one lasted, by the event's id ("11 weeks").
 */
export function diaryGroups(
  events: readonly ProductEvent[],
  products: ReadonlyMap<string, string | DiaryProduct>,
  now: Date = new Date(),
  lasted: ReadonlyMap<string, string> = new Map(),
): DiaryGroup[] {
  const groups = new Map<string, DiaryEntry[]>();
  const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at));
  for (const e of sorted) {
    const found = products.get(e.libraryItemId);
    if (!found) continue;
    const product: DiaryProduct = typeof found === 'string' ? { name: found } : found;
    const shade = product.shade ?? '';
    const name = `${product.name}${shade}`;
    const then = new Date(e.at);
    const days = Math.round((startOfDay(now) - startOfDay(then)) / DAY);
    const time =
      days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const parts = eventParts(e, name);
    const after = lasted.get(e.id);
    const line = `${parts.before}${parts.product}${parts.after}${after ? ` after ${after}` : ''}`;
    const day = `${then.getFullYear()}-${String(then.getMonth() + 1).padStart(2, '0')}-${String(then.getDate()).padStart(2, '0')}`;
    const entry: DiaryEntry = {
      ...parts,
      id: e.id,
      libraryItemId: e.libraryItemId,
      type: e.type,
      time,
      label: `${line}, ${whenLabel(e.at, now)}`,
      verb: `${eventVerb(e)}${after ? ` after ${after}` : ''}`,
      short: `${shortName(product.name)}${shade}`,
      imageUrl: product.imageUrl ?? null,
      category: product.category ?? 'other',
      day,
    };
    const key = day.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return [...groups].map(([key, entries]) => ({ key, title: monthTitle(key, now), entries, rows: foldRows(entries) }));
}

/** Folds events next to each other that did the same thing on the same day into one row. */
export function foldRows(entries: readonly DiaryEntry[]): DiaryRow[] {
  const rows: DiaryRow[] = [];
  let run: DiaryEntry[] = [];
  const flush = () => {
    const first = run[0];
    if (!first) return;
    if (run.length === 1) rows.push({ kind: 'one', entry: first });
    else
      rows.push({
        kind: 'many',
        id: `${first.day}:${first.verb}:${first.id}`,
        verb: first.verb,
        type: first.type,
        time: first.time,
        label: `${first.verb}, ${run.length} products: ${run.map((e) => e.short).join(', ')}${first.time ? `, ${first.time}` : ''}`,
        entries: run,
      });
    run = [];
  };
  for (const e of entries) {
    const last = run[run.length - 1];
    if (last && (last.day !== e.day || last.verb !== e.verb)) flush();
    // The same product again (its date taken off and put back) isn't another product: the newest line stands for it.
    if (!run.some((r) => r.libraryItemId === e.libraryItemId)) run.push(e);
  }
  flush();
  return rows;
}
