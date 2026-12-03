import type { ProductEvent } from '@/domain/events';
import { archivePatch, dateLabel, daysUntil, expiresOn, timeLeftLabel, restorePatch, todayISO, type ItemPatch, type OwnershipStatus, type ProductCategory, type RepurchaseIntent, type UsageStatus } from '@/domain/library';

/** What a card needs to know about a library entry. */
export type AttentionEntry = {
  id: string;
  name: string;
  version: number;
  ownershipStatus: OwnershipStatus;
  usageStatus: UsageStatus | null;
  repurchaseIntent: RepurchaseIntent | null;
  /** Already on your list to buy again (D42). */
  onList?: boolean;
  finishedAt: string | null;
  openedOn: string | null;
  lastsMonths: number | null;
  packExpiresOn?: string | null;
  /** Archived products get no reminders, except a lent one when it's time to ask for it back (D37). */
  archivedAt?: string | null;
  archiveReason?: string | null;
  lentTo?: string | null;
  remindOn?: string | null;
  /** For the picture on the card: the product's photo, else its drawing by category. */
  imageUrl?: string | null;
  category?: ProductCategory;
  /** The catalogue shade or size it is: two active entries with the same one are the same product (D84). */
  catalogueVariantId?: string | null;
  /** The name as it was typed, for "in Want as “toner”". */
  typedName?: string | null;
};

export type AttentionCard = {
  /** Stable for one situation: a dismissed card returns only when its situation changes. */
  id: string;
  kind: 'expires' | 'buyAgain' | 'openIt' | 'lent' | 'catalogued' | 'twice';
  itemId: string;
  itemVersion: number;
  /** The few words on the tag that hangs on the product: "3 wks", "opened?". */
  short: string;
  /** The small capitals above the title in the sheet: "EXPIRES SOON". */
  kicker: string;
  /** The full sentence, for screen readers and anywhere there's room. */
  title: string;
  body: string;
  /** What's happening in two or three words, shown big on Home: "3 weeks left", "Opened yet?". */
  headline: string;
  /** The product's short name for the line under the headline (shortName). */
  name: string;
  imageUrl: string | null;
  category: ProductCategory;
  /** What the main button does: save a patch, or (open) go to the product. */
  action: { label: string; patch: ItemPatch; open?: boolean; combine?: { dropId: string } };
  /** A second answer that also saves (lent: "They can keep it"); otherwise Later only hides the card. */
  second?: { label: string; patch: ItemPatch };
  laterLabel: string;
};

/** Expiring products show from a month before their date until a month after. */
export const EXPIRY_WINDOW_DAYS = 30;
/** "Buy it again?" shows for a month after using something up. */
export const BUY_AGAIN_DAYS = 30;
/** "Just bought" means moved from Want to Have in the last week. */
export const JUST_BOUGHT_DAYS = 7;
export const MAX_CARDS = 3;
/** "Now in the catalogue" shows for two weeks after approval. */
export const CATALOGUED_DAYS = 14;

const DAY = 86_400_000;

/**
 * A product's name without the add-ons that make it long on a small card:
 * "Hyaluron-Filler Day Cream SPF 15 for Dry Skin" → "Hyaluron-Filler Day Cream".
 * Drops anything in brackets, after a dash, from a lower-case "for"/"with" on ("With Me" in a
 * title stays), and SPF figures. Keeps the full name when nothing would be left.
 */
export function shortName(name: string): string {
  const full = name.replace(/\s+/g, ' ').trim();
  const short = full
    .replace(/\s*[([].*?[)\]]/g, '')
    .split(/\s+[-–—|]\s+/)[0]!
    .replace(/\s+(for|with|pour|avec)\s.*$/, '')
    .replace(/\s*\bSPF\s?\d+\+?.*$/i, '')
    .replace(/[\s,·:;-]+$/, '')
    .trim();
  return short || full;
}

/** "3 weeks left" with a capital, for a headline. */
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** How long is left, in as few characters as fit on a tag. */
export function tagFor(days: number): string {
  if (days < 0) return 'expired';
  if (days === 0) return 'today';
  if (days === 1) return '1 day';
  if (days < 14) return `${days} days`;
  return `${Math.round(days / 7)} wks`;
}

/**
 * The needs-attention cards for Home, most urgent first, at most three:
 * something expiring, something used up you said you'd buy again, and something
 * you've started or just bought without an opening date. Pure: everything it needs
 * is passed in, so it is easy to test and costs no extra requests.
 */
export function attentionCards(
  entries: readonly AttentionEntry[],
  recentEvents: readonly ProductEvent[],
  dismissed: ReadonlySet<string>,
  now: Date = new Date(),
): AttentionCard[] {
  const today = todayISO(now);
  const expiring: { days: number; card: AttentionCard }[] = [];
  const buyAgain: AttentionCard[] = [];
  const openIt: AttentionCard[] = [];
  const lent: AttentionCard[] = [];
  const catalogued: AttentionCard[] = [];
  const twice: AttentionCard[] = [];

  const justBought = new Set(
    recentEvents
      .filter(
        (e) =>
          ((e.type === 'status_changed' && e.from === 'wishlist') || e.type === 'purchased') &&
          e.to === 'owned' &&
          now.getTime() - new Date(e.at).getTime() <= JUST_BOUGHT_DAYS * DAY,
      )
      .map((e) => e.libraryItemId),
  );

  // A product you added yourself is now in the catalogue (D38): say so once.
  const names = new Map(entries.map((e) => [e.id, e]));
  const about = (e: AttentionEntry) => ({ name: shortName(e.name), imageUrl: e.imageUrl ?? null, category: e.category ?? 'other' });
  for (const ev of recentEvents) {
    const e = names.get(ev.libraryItemId);
    if (ev.type !== 'catalogued' || !e || e.archivedAt) continue;
    if (now.getTime() - new Date(ev.at).getTime() > CATALOGUED_DAYS * DAY) continue;
    catalogued.push({
      id: `catalogued:${e.id}:${ev.id}`,
      kind: 'catalogued',
      itemId: e.id,
      itemVersion: e.version,
      short: 'new',
      kicker: 'NOW IN THE CATALOGUE',
      headline: 'Now in the catalogue',
      ...about(e),
      title: `${e.name} is in the catalogue`,
      body: 'Thanks for suggesting it. It has its photo and everyone’s ratings now.',
      action: { label: 'See it', patch: {}, open: true },
      // It's news, not a reminder: OK just closes it.
      laterLabel: 'OK',
    });
  }

  for (const e of entries) {
    if (e.archivedAt) {
      if (e.archiveReason === 'lent' && e.remindOn && e.remindOn <= today) {
        const since = -daysUntil(e.archivedAt.slice(0, 10), now);
        lent.push({
          id: `lent:${e.id}:${e.remindOn}`,
          kind: 'lent',
          itemId: e.id,
          itemVersion: e.version,
          short: 'lent',
          headline: e.lentTo ? `Still with ${e.lentTo}` : 'Still lent',
          ...about(e),
          kicker: since >= 28 ? `LENT · ${Math.round(since / 30) <= 1 ? 'A MONTH' : `${Math.round(since / 30)} MONTHS`} AGO` : 'LENT',
          title: `${e.lentTo ?? 'Someone'} has your ${e.name}`,
          body: 'Got it back? Or they can keep it.',
          action: { label: 'Got it back', patch: restorePatch('owned') },
          second: { label: 'They can keep it', patch: { archive_reason: 'gave_away', lent_to: null, remind_on: null } },
          laterLabel: 'Later',
        });
      }
      continue;
    }
    if (e.ownershipStatus === 'owned') {
      const best = expiresOn(e.openedOn, e.lastsMonths, e.packExpiresOn ?? null);
      if (best) {
        const days = daysUntil(best, now);
        if (days <= EXPIRY_WINDOW_DAYS && days >= -EXPIRY_WINDOW_DAYS) {
          expiring.push({
            days,
            card: {
              id: `expires:${e.id}:${best}`,
              kind: 'expires',
              itemId: e.id,
              itemVersion: e.version,
              short: tagFor(days),
              headline: days < 0 ? 'Past its date' : sentence(timeLeftLabel(days)),
              ...about(e),
              kicker: days < 0 ? 'EXPIRED' : 'EXPIRES SOON',
              title: days < 0 ? `${e.name} is past its date` : `${e.name} expires soon`,
              body: `Best before ${dateLabel(best)} · ${timeLeftLabel(days)}`,
              // Past its date: Toss it archives it as expired (D37); still using it just hides the card.
              action:
                days < 0
                  ? { label: 'Toss it', patch: archivePatch('expired', {}, now) }
                  : { label: 'Mark used up', patch: { ownership_status: 'finished', usage_status: null } },
              laterLabel: days < 0 ? 'Still using it' : 'Later',
            },
          });
        }
      } else if (!e.openedOn && (justBought.has(e.id) || e.usageStatus === 'using')) {
        const bought = justBought.has(e.id);
        openIt.push({
          id: `openIt:${e.id}`,
          kind: 'openIt',
          itemId: e.id,
          itemVersion: e.version,
          short: 'opened?',
          headline: 'Opened yet?',
          ...about(e),
          kicker: bought ? 'JUST BOUGHT' : 'NO OPENING DATE',
          title: bought ? `${e.name} is here — opened it yet?` : `When did you open ${e.name}?`,
          body: 'Add the date to get a reminder before it expires.',
          action: { label: 'Opened today', patch: { opened_on: today } },
          laterLabel: 'Skip',
        });
      }
    } else if (e.ownershipStatus === 'finished' && e.repurchaseIntent === 'yes' && e.finishedAt && !e.onList) {
      const since = -daysUntil(e.finishedAt, now);
      if (since >= 0 && since <= BUY_AGAIN_DAYS) {
        buyAgain.push({
          id: `buyAgain:${e.id}:${e.finishedAt}`,
          kind: 'buyAgain',
          itemId: e.id,
          itemVersion: e.version,
          short: 'buy again?',
          headline: 'Used up. Buy again?',
          ...about(e),
          kicker: 'BUY AGAIN?',
          title: `Used up ${e.name} — buy it again?`,
          body: 'You said you would. It stays in Empties and shows in Want until you buy it.',
          // On your list as well as Empties (D42), so its history and count stay where they are.
          action: { label: 'Add to Want', patch: { on_list: true } },
          laterLabel: 'Later',
        });
      }
    }
  }

  // The same product twice (D84), usually after an admin merged one you added into another.
  // The entry further along is kept: Have, then Empties, then Want.
  const rank: Record<OwnershipStatus, number> = { owned: 0, finished: 1, wishlist: 2 };
  const where: Record<OwnershipStatus, string> = { owned: 'Have', finished: 'Empties', wishlist: 'Want' };
  const byVariant = new Map<string, AttentionEntry[]>();
  for (const e of entries) {
    if (e.archivedAt || !e.catalogueVariantId) continue;
    byVariant.set(e.catalogueVariantId, [...(byVariant.get(e.catalogueVariantId) ?? []), e]);
  }
  for (const [variant, list] of byVariant) {
    if (list.length < 2) continue;
    const [keep, drop] = [...list].sort((a, b) => rank[a.ownershipStatus] - rank[b.ownershipStatus]);
    if (!keep || !drop) continue;
    const as = (e: AttentionEntry) => (e.typedName && e.typedName !== e.name ? ` as “${e.typedName}”` : '');
    const places =
      keep.ownershipStatus === drop.ownershipStatus
        ? `Both in ${where[keep.ownershipStatus]}${as(drop)}`
        : `In ${where[keep.ownershipStatus]}${as(keep)}, and in ${where[drop.ownershipStatus]}${as(drop)}`;
    twice.push({
      id: `twice:${variant}:${[keep.id, drop.id].sort().join(':')}`,
      kind: 'twice',
      itemId: keep.id,
      itemVersion: keep.version,
      short: '×2',
      kicker: 'TWO OF THE SAME',
      headline: 'Two of the same',
      ...about(keep),
      title: `${keep.name}, twice`,
      body: `${places}. Make them one, or keep both if you have a spare or want another.`,
      action: { label: 'Make it one', patch: {}, combine: { dropId: drop.id } },
      laterLabel: 'Keep both',
    });
  }

  expiring.sort((a, b) => a.days - b.days);
  return [...twice, ...expiring.map((x) => x.card), ...catalogued, ...lent, ...buyAgain, ...openIt].filter((c) => !dismissed.has(c.id)).slice(0, MAX_CARDS);
}
