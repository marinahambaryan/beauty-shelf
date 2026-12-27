import { normalize } from './duplicates';
import { usedUpCount, type Placed } from './places';
import { dateLabel, todayISO, type ItemPatch, type OwnershipStatus, type RepurchaseIntent, type UsageStatus } from './library';

/**
 * My shelf (D126) shows what you have in three places: your routine, what's open besides it, and
 * the drawer with spares. A spare is another one of a product you have, not opened yet.
 */
export type Had = {
  id: string;
  catalogueVariantId: string | null;
  brand: string;
  name: string;
  variant: string | null;
  ownershipStatus: OwnershipStatus;
  usageStatus: UsageStatus | null;
  openedOn: string | null;
  packExpiresOn: string | null;
  archivedAt: string | null;
  createdAt: string;
  movedInAt?: string | null;
};

type Named = Pick<Had, 'catalogueVariantId' | 'brand' | 'name' | 'variant'>;
const nameKey = (e: Named) => [e.brand, e.name, e.variant ?? ''].map(normalize).join('|');

/**
 * Your products with every one of the same kept together: the same shade or size of the same
 * product. Another shade isn't the same: you'd use both. One that couldn't join the catalogue yet
 * still counts as the same when its name does.
 */
export function groupSame<T extends Named>(entries: readonly T[]): Map<string, T[]> {
  const byName = new Map(entries.flatMap((e) => (e.catalogueVariantId ? [[nameKey(e), e.catalogueVariantId] as const] : [])));
  const groups = new Map<string, T[]>();
  for (const e of entries) {
    const key = e.catalogueVariantId ?? byName.get(nameKey(e)) ?? nameKey(e);
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  return groups;
}

/** Every one of the same product as `entry`, itself included. */
export const sameAs = <T extends Named & { id: string }>(entries: readonly T[], entry: T): T[] =>
  [...groupSame(entries).values()].find((g) => g.some((e) => e.id === entry.id)) ?? [entry];

export type SpareGroup<T> = { key: string; items: T[] };

/** Newest first: when it was opened, else when it came into Have. */
const since = (e: Had) => e.openedOn ?? (e.movedInAt ?? e.createdAt).slice(0, 10);

/**
 * Everything in Have that isn't in your routine, split into what's open and your spares.
 * Not opened yet counts as a spare when you said so, or when you have another one that's open or
 * that you've had longer. A product with no opening date and no twin is taken as open: most
 * people never fill the date in.
 */
export function splitHave<T extends Had>(
  entries: readonly T[],
  routine: ReadonlySet<string>,
): {
  /** One for each product: two open at once stand as one, with ×2 (`times`). */
  alsoOpen: T[];
  spares: SpareGroup<T>[];
  /** How many are open, for the ones that stand for more than themselves. */
  times: Map<string, number>;
} {
  const groups = groupSame(entries.filter((e) => e.ownershipStatus === 'owned' && !e.archivedAt));
  const times = new Map<string, number>();

  const alsoOpen: T[] = [];
  const spares: SpareGroup<T>[] = [];
  for (const [key, group] of groups) {
    const inUse = (e: T) => routine.has(e.id) || e.openedOn !== null || e.usageStatus === 'using';
    const waiting = group.filter((e) => !inUse(e));
    // With none in use, the one you've had longest is the one you're using.
    const oldest = group.some(inUse) ? undefined : [...waiting].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    const spare = waiting.filter((e) => e.usageStatus === 'unopened' || e !== oldest);
    const onShelf = group.filter((e) => routine.has(e.id));
    const rest = group.filter((e) => !routine.has(e.id) && !spare.includes(e)).sort((a, b) => since(b).localeCompare(since(a)));
    // The one in your routine stands for the others too; without one, the newest does.
    const front = onShelf[0] ?? rest[0];
    if (front && !onShelf.length) alsoOpen.push(front);
    if (front && rest.length + Math.min(onShelf.length, 1) > 1) times.set(front.id, rest.length + Math.min(onShelf.length, 1));
    if (spare.length) spares.push({ key, items: spare.sort(firstToOpen) });
  }
  alsoOpen.sort((a, b) => since(b).localeCompare(since(a)));
  const newest = (g: SpareGroup<T>) => g.items.reduce((max, e) => (e.createdAt > max ? e.createdAt : max), '');
  spares.sort((a, b) => newest(b).localeCompare(newest(a)));
  return { alsoOpen, spares, times };
}

/** The one to open first: the earliest date on the pack, else the one you've had longest. */
function firstToOpen(a: Had, b: Had): number {
  if (a.packExpiresOn && b.packExpiresOn && a.packExpiresOn !== b.packExpiresOn) return a.packExpiresOn.localeCompare(b.packExpiresOn);
  if (Boolean(a.packExpiresOn) !== Boolean(b.packExpiresOn)) return a.packExpiresOn ? -1 : 1;
  return a.createdAt.localeCompare(b.createdAt);
}

export const spareCount = (groups: readonly SpareGroup<unknown>[]) => groups.reduce((n, g) => n + g.items.length, 0);

/** "Open it" in the drawer: it leaves the spares and stands with what's open. */
export const openSparePatch = (now = new Date()): ItemPatch => ({ usage_status: 'using', opened_on: todayISO(now) });
/** Undo for that: a spare again, exactly as it was. */
export const closeSparePatch = (before: Pick<Had, 'usageStatus' | 'openedOn'>): ItemPatch => ({ usage_status: before.usageStatus, opened_on: before.openedOn });

/** The small line under a spare: the date on its pack, else when you got it. */
export function spareLine(e: Had, now = new Date()): string {
  if (e.packExpiresOn) return `Pack date ${dateLabel(e.packExpiresOn).split(' ').slice(1).join(' ')}`;
  const got = todayISO(new Date(e.movedInAt ?? e.createdAt));
  return got === todayISO(now) ? 'Added today' : `Added ${dateLabel(got)}`;
}

/** What you have of one product now, for its page: each open one, the spares, and whether you want more. */
export type Bottles<T> = {
  /** All of them, also in Want and Empties. Archived ones aren't here. */
  all: T[];
  /** Open now, the one you've used longest first. */
  open: T[];
  /** Not opened yet, the one to open first in front. */
  spares: T[];
  wanted: boolean;
  /** You said you won't buy it again, and it isn't in Want. */
  never: boolean;
};

export function bottlesOf<T extends Had & { onList: boolean; repurchaseIntent: RepurchaseIntent | null }>(
  entries: readonly T[],
  entry: T,
  routine: ReadonlySet<string>,
): Bottles<T> {
  const all = sameAs(entries.filter((e) => !e.archivedAt), entry).filter((e) => !e.archivedAt);
  const spares = splitHave(all, routine).spares.flatMap((g) => g.items);
  const open = all
    .filter((e) => e.ownershipStatus === 'owned' && !spares.includes(e))
    .sort((a, b) => since(a).localeCompare(since(b)));
  const wanted = all.some((e) => e.ownershipStatus === 'wishlist' || e.onList);
  return { all, open, spares, wanted, never: !wanted && all.some((e) => e.repurchaseIntent === 'no') };
}

/**
 * The one ⋯ on the product page acts on: the one you have now. Opened from Empties or Want, the
 * page is on another of the same, and removing that would take the used-up one and leave the open one.
 */
export const menuActsOn = <T extends Had>({ open, spares }: Pick<Bottles<T>, 'open' | 'spares'>, entry: T): T =>
  entry.archivedAt || entry.ownershipStatus === 'owned' ? entry : (open[0] ?? spares[0] ?? entry);

/**
 * Whether taking it out of Have is the same as removing it: it was never used up, so it has nothing
 * to stay for, and another of the same product is kept. The menu then has one row for both.
 */
export const outOfHaveRemoves = <T extends Had & Placed>(mine: T, all: readonly T[]): boolean =>
  mine.ownershipStatus === 'owned' && usedUpCount(mine) === 0 && all.some((e) => e.id !== mine.id);

/** Another one you just got: where it goes. */
export type Placing = 'spare' | 'opened';
export const placingPatch = (how: Placing, now = new Date()): ItemPatch =>
  how === 'spare' ? { usage_status: 'unopened', opened_on: null } : { usage_status: 'using', opened_on: todayISO(now) };
