import { normalize } from './duplicates';
import { dateLabel, todayISO, type ItemPatch, type OwnershipStatus, type UsageStatus } from './library';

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

/** The same shade or size of the same product. Another shade isn't a spare: you'd use both. */
const sameKey = (e: Had) => e.catalogueVariantId ?? [e.brand, e.name, e.variant ?? ''].map(normalize).join('|');

export type SpareGroup<T> = { key: string; items: T[] };

/** Newest first: when it was opened, else when it came into Have. */
const since = (e: Had) => e.openedOn ?? (e.movedInAt ?? e.createdAt).slice(0, 10);

/**
 * Everything in Have that isn't in your routine, split into what's open and your spares.
 * Not opened yet counts as a spare when you said so, or when you have another one that's open or
 * that you've had longer. A product with no opening date and no twin is taken as open: most
 * people never fill the date in.
 */
export function splitHave<T extends Had>(entries: readonly T[], routine: ReadonlySet<string>): { alsoOpen: T[]; spares: SpareGroup<T>[] } {
  const have = entries.filter((e) => e.ownershipStatus === 'owned' && !e.archivedAt);
  const groups = new Map<string, T[]>();
  for (const e of have) groups.set(sameKey(e), [...(groups.get(sameKey(e)) ?? []), e]);

  const alsoOpen: T[] = [];
  const spares: SpareGroup<T>[] = [];
  for (const [key, group] of groups) {
    const inUse = (e: T) => routine.has(e.id) || e.openedOn !== null || e.usageStatus === 'using';
    const waiting = group.filter((e) => !inUse(e));
    // With none in use, the one you've had longest is the one you're using.
    const oldest = group.some(inUse) ? undefined : [...waiting].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    const spare = waiting.filter((e) => e.usageStatus === 'unopened' || e !== oldest);
    alsoOpen.push(...group.filter((e) => !routine.has(e.id) && !spare.includes(e)));
    if (spare.length) spares.push({ key, items: spare.sort(firstToOpen) });
  }
  alsoOpen.sort((a, b) => since(b).localeCompare(since(a)));
  const newest = (g: SpareGroup<T>) => g.items.reduce((max, e) => (e.createdAt > max ? e.createdAt : max), '');
  spares.sort((a, b) => newest(b).localeCompare(newest(a)));
  return { alsoOpen, spares };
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
