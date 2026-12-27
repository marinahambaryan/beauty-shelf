import type { Database } from '@/data/database.types';

type Enums = Database['public']['Enums'];
export type OwnershipStatus = Enums['ownership_status'];
export type UsageStatus = Enums['usage_status'];
export type RepurchaseIntent = Enums['repurchase_intent'];
export type ProductCategory = Enums['product_category'];

/** As the app shows them everywhere, like Profile's tabs: Empties · Have · Want (D57). */
export const OWNERSHIP_STATUSES: readonly OwnershipStatus[] = ['finished', 'owned', 'wishlist'];
export const USAGE_STATUSES: readonly UsageStatus[] = ['unopened', 'using', 'paused'];
/** In the same order everywhere, Search's Browse included. */
export const CATEGORIES: readonly ProductCategory[] = [
  'skincare', 'makeup', 'fragrance', 'haircare', 'body', 'tools', 'other',
];

export const ownershipLabel: Record<OwnershipStatus, string> = {
  wishlist: 'Want',
  owned: 'Have',
  finished: 'Empties',
};
export const usageLabel: Record<UsageStatus, string> = {
  unopened: 'Unopened',
  using: 'Using',
  paused: 'Paused',
};
/** Why a product was archived (D37). Used up isn't one: that has its own tab. */
export type ArchiveReason = 'expired' | 'didnt_suit' | 'gave_away' | 'lent' | 'lost' | 'other';
export const ARCHIVE_REASONS: readonly ArchiveReason[] = ['expired', 'didnt_suit', 'gave_away', 'lent', 'lost', 'other'];
export const archiveReasonLabel: Record<ArchiveReason, string> = {
  expired: 'Expired',
  didnt_suit: 'Didn’t suit me',
  gave_away: 'Gave it away',
  lent: 'Lent it',
  lost: 'Lost or broke it',
  other: 'Something else',
};
export const isArchiveReason = (v: unknown): v is ArchiveReason =>
  typeof v === 'string' && (ARCHIVE_REASONS as readonly string[]).includes(v);
/** A note on an archived product: one short line. */
export const ARCHIVE_NOTE_MAX = 140;
/** Ask for a lent product back after this many days. */
export const LENT_REMIND_DAYS = 30;

export const categoryLabel: Record<ProductCategory, string> = {
  makeup: 'Makeup',
  skincare: 'Skincare',
  fragrance: 'Fragrance',
  haircare: 'Haircare',
  body: 'Body',
  tools: 'Tools',
  other: 'Other',
};

/** Library system views. "all" is not a status — it is the union. */
export type LibraryView = 'all' | OwnershipStatus;
export const LIBRARY_VIEWS: readonly LibraryView[] = ['all', 'wishlist', 'owned', 'finished'];
export const libraryViewLabel: Record<LibraryView, string> = { all: 'All', ...ownershipLabel };

export type StatusPatch = {
  ownership_status: OwnershipStatus;
  usage_status: UsageStatus | null;
  finished_at?: string | null;
};

/**
 * Client-side mirror of the database status rules (library_items_status_rules trigger),
 * used to build the update payload and an optimistic preview. The database stays the
 * source of truth; this only avoids sending combinations it would rewrite anyway.
 * Notes, rating and repurchase intent are deliberately untouched by any transition.
 */
export function statusPatch(
  next: OwnershipStatus,
  current: { ownership_status: OwnershipStatus; usage_status: UsageStatus | null },
  requestedUsage?: UsageStatus | null,
): StatusPatch {
  if (next !== 'owned') return { ownership_status: next, usage_status: null };
  const usage =
    requestedUsage !== undefined
      ? requestedUsage
      : current.ownership_status === 'owned'
        ? current.usage_status
        : null;
  return { ownership_status: 'owned', usage_status: usage };
}

/** Builds the human label for a product + variant, skipping meaningless default variants. */
export function productTitle(p: { brand: string; name: string; variant?: string | null }): {
  brand: string;
  name: string;
  variant: string | null;
} {
  const variant = p.variant?.trim() ? p.variant.trim() : null;
  return { brand: p.brand.trim(), name: p.name.trim(), variant };
}

export type LibrarySort = 'recent' | 'name' | 'brand' | 'rating';
export const librarySortLabel: Record<LibrarySort, string> = {
  recent: 'Recently updated',
  name: 'Product name',
  brand: 'Brand',
  rating: 'Rating',
};

type Sortable = { name: string; brand: string; rating: number | null; updatedAt: string };

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/** Stable sort for library rows. Unrated items sort after rated ones. */
export function sortLibrary<T extends Sortable>(items: readonly T[], sort: LibrarySort): T[] {
  const byName = (a: T, b: T) => collator.compare(a.name, b.name) || collator.compare(a.brand, b.brand);
  const copy = [...items];
  switch (sort) {
    case 'name':
      return copy.sort(byName);
    case 'brand':
      return copy.sort((a, b) => collator.compare(a.brand, b.brand) || byName(a, b));
    case 'rating':
      return copy.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byName(a, b));
    case 'recent':
    default:
      return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || byName(a, b));
  }
}

/** Case/diacritic-insensitive local filter for an already-loaded library. */
export function matchesQuery(item: { name: string; brand: string; variant?: string | null }, query: string) {
  const norm = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  const haystack = norm(`${item.brand} ${item.name} ${item.variant ?? ''}`);
  return norm(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

export const REPURCHASE_INTENTS: readonly RepurchaseIntent[] = ['yes', 'unsure', 'no'];
export const repurchaseLabel: Record<RepurchaseIntent, string> = { yes: 'Yes', unsure: 'Not sure', no: 'No' };

/** The editable experience of one library item, as the editor holds it. */
export type ItemDraft = {
  ownershipStatus: OwnershipStatus;
  usageStatus: UsageStatus | null;
  rating: number | null;
  repurchaseIntent: RepurchaseIntent | null;
  /** Already validated: YYYY-MM-DD or null. */
  finishedAt: string | null;
  /** When it was opened, YYYY-MM-DD or null. */
  openedOn: string | null;
  /** How long it lasts after opening (the open-jar symbol), in months. */
  lastsMonths: number | null;
  /** The date printed on the pack, stored as that month's last day (D50). */
  packExpiresOn: string | null;
  notes: string | null;
};

export type ItemPatch = Partial<{
  ownership_status: OwnershipStatus;
  usage_status: UsageStatus | null;
  rating: number | null;
  repurchase_intent: RepurchaseIntent | null;
  finished_at: string | null;
  opened_on: string | null;
  lasts_months: number | null;
  pack_expires_on: string | null;
  notes: string | null;
  archived_at: string | null;
  archive_reason: ArchiveReason | null;
  archive_note: string | null;
  lent_to: string | null;
  remind_on: string | null;
  on_list: boolean;
  keep_own_photo: boolean;
  show_polaroid: boolean;
}>;

/**
 * A new one isn't opened yet, and the date printed on the old pack isn't its date. How long it
 * lasts after opening stays: that's the same for every one.
 */
export const newOnePatch: ItemPatch = { opened_on: null, pack_expires_on: null };

/**
 * Into Want because you never had it, or it wasn't used up after all: any opening and pack dates
 * were a mistake, and would come back with the one you buy later.
 */
export const toWantPatch: ItemPatch = { ownership_status: 'wishlist', ...newOnePatch };

/** Archive now; the reason, note and who has it are optional (D37). */
export function archivePatch(
  reason: ArchiveReason | null = null,
  extra: { note?: string | null; lentTo?: string | null; remindOn?: string | null } = {},
  now: Date = new Date(),
): ItemPatch {
  const note = extra.note?.trim() || null;
  const lent = reason === 'lent';
  return {
    archived_at: now.toISOString(),
    archive_reason: reason,
    archive_note: note ? note.slice(0, ARCHIVE_NOTE_MAX) : null,
    lent_to: lent ? extra.lentTo?.trim() || null : null,
    remind_on: lent ? (extra.remindOn ?? null) : null,
  };
}

/** Brings an archived product back, optionally into another tab (Got it back → Have). */
export function restorePatch(status?: OwnershipStatus): ItemPatch {
  return {
    archived_at: null,
    archive_reason: null,
    archive_note: null,
    lent_to: null,
    remind_on: null,
    ...(status ? { ownership_status: status, ...(status !== 'owned' ? { usage_status: null } : {}) } : {}),
  };
}

/**
 * The columns that actually changed between the saved item and the draft, applying the
 * same status rules as the database (usage only while Owned). An empty patch means
 * there is nothing to save. A finished date only travels while the item is Finished:
 * leaving Finished keeps the stored date, as the database does.
 */
export function itemPatch(saved: ItemDraft, draft: ItemDraft): ItemPatch {
  const patch: ItemPatch = {};
  const usage = draft.ownershipStatus === 'owned' ? draft.usageStatus : null;
  if (draft.ownershipStatus !== saved.ownershipStatus) patch.ownership_status = draft.ownershipStatus;
  if (usage !== saved.usageStatus) patch.usage_status = usage;
  if (draft.rating !== saved.rating) patch.rating = draft.rating;
  if (draft.repurchaseIntent !== saved.repurchaseIntent) patch.repurchase_intent = draft.repurchaseIntent;
  if (draft.ownershipStatus === 'finished' && draft.finishedAt !== saved.finishedAt) patch.finished_at = draft.finishedAt;
  if (draft.openedOn !== saved.openedOn) patch.opened_on = draft.openedOn;
  if (draft.lastsMonths !== saved.lastsMonths) patch.lasts_months = draft.lastsMonths;
  if (draft.packExpiresOn !== saved.packExpiresOn) patch.pack_expires_on = draft.packExpiresOn;
  if ((draft.notes ?? null) !== (saved.notes ?? null)) patch.notes = draft.notes;
  return patch;
}

/** What a shade/size picker should call its choices, from what the variants carry. */
export function variantKind(variants: readonly { shadeName: string | null; sizeLabel: string | null }[]): 'Shade' | 'Size' {
  return variants.some((v) => v.shadeName) ? 'Shade' : 'Size';
}

/** A reminder about something you lent that is still to come. One that has come is on Home until you answer it. */
export const remindsAhead = (remindOn: string | null, now = new Date()): boolean => Boolean(remindOn && remindOn > todayISO(now));

/**
 * The reminder to save when you edit something you lent. A date still to come stays; asking again
 * after it has come starts a new month (with the old date, no reminder ever came).
 */
export function lentReminder(saved: string | null, wanted: boolean, inAMonth: string, now = new Date()): string | null {
  if (remindsAhead(saved, now)) return wanted ? saved : null;
  return wanted ? inAMonth : saved;
}

/** Today in the device's time zone, as YYYY-MM-DD. */
export function todayISO(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The periods printed in the open-jar symbol on packaging, in months. */
export const LASTS_MONTHS = [3, 6, 12, 18, 24] as const;

const isoOf = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Tools (a brush, a lash curler) have no date to pass, so nothing asks for one. You can still add it. */
export const asksForDate = (category: ProductCategory | undefined): boolean => category !== 'tools';

/**
 * Best before: the opening date plus the months it lasts, as YYYY-MM-DD. A day that
 * doesn't exist in the target month falls back to that month's last day (31 Aug + 6 → 28 Feb).
 * With the date on the pack (D50), the earlier of the two; the pack date counts even
 * before it's opened.
 */
export function expiresOn(openedOn: string | null, lastsMonths: number | null, packOn: string | null = null): string | null {
  const afterOpening = afterOpeningOn(openedOn, lastsMonths);
  if (afterOpening && packOn) return afterOpening < packOn ? afterOpening : packOn;
  return afterOpening ?? packOn;
}

function afterOpeningOn(openedOn: string | null, lastsMonths: number | null): string | null {
  if (!openedOn || !lastsMonths) return null;
  const [y, m, d] = openedOn.split('-').map(Number) as [number, number, number];
  const total = m - 1 + lastsMonths;
  const ty = y + Math.floor(total / 12);
  const tm = total % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return isoOf(ty, tm, Math.min(d, last));
}

/** Whole days from today until a YYYY-MM-DD date; negative once it has passed. */
export function daysUntil(date: string, now = new Date()): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const target = Date.UTC(y, m - 1, d);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}

/** Days as whole months, by the average month: 30 a month turned two years into "25 months". */
export function monthsIn(days: number): number {
  return Math.round(days / 30.44);
}

/** "3 weeks left", "5 days left", "expired 2 days ago" — for a best-before date. */
export function timeLeftLabel(days: number): string {
  if (days === -1) return 'expired yesterday';
  if (days <= -60) return `expired ${monthsIn(-days)} months ago`;
  if (days < 0) return `expired ${-days} days ago`;
  if (days === 0) return 'expires today';
  if (days === 1) return '1 day left';
  if (days < 14) return `${days} days left`;
  if (days < 60) return `${Math.round(days / 7)} weeks left`;
  return `${monthsIn(days)} months left`;
}

/** The same as a full thought, for a product still in date: "Expires in 9 days", "Expires today". */
export function expiresInLabel(days: number): string {
  if (days === 0) return 'Expires today';
  if (days === 1) return 'Expires tomorrow';
  return `Expires in ${timeLeftLabel(days).replace(' left', '')}`;
}

/** A YYYY-MM-DD date as people read it: "2 Dec 2026". */
export function dateLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
