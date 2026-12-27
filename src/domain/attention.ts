import type { ProductEvent } from '@/domain/events';
import { normalize } from '@/domain/duplicates';
import { archivePatch, asksForDate, dateLabel, daysUntil, expiresInLabel, expiresOn, monthsIn, timeLeftLabel, restorePatch, todayISO, type ItemPatch, type OwnershipStatus, type ProductCategory, type RepurchaseIntent, type UsageStatus } from '@/domain/library';

/** What a card needs to know about a library entry. */
export type AttentionEntry = {
  brand?: string;
  /** The shade or size, when it has one. */
  variant?: string | null;
  id: string;
  name: string;
  version: number;
  ownershipStatus: OwnershipStatus;
  usageStatus: UsageStatus | null;
  repurchaseIntent: RepurchaseIntent | null;
  /** Already on your list to buy again (D42). */
  onList?: boolean;
  finishedAt: string | null;
  /** How many times it's been used up, to say what "Make it one" loses. */
  timesUsedUp?: number;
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
  createdAt?: string;
  /** The name as it was typed, for "in Want as “toner”". */
  typedName?: string | null;
};

/** "Two of the same" for these two entries, whichever way round. */
export const twiceCardId = (variant: string, a: string, b: string) => `twice:${variant}:${[a, b].sort().join(':')}`;

/** The same card for a product just added and each one like it you had: all "kept" when you meant to add another. */
export function twiceCardIds(entries: readonly { id: string; catalogueVariantId?: string | null }[], addedId: string): string[] {
  const variant = entries.find((e) => e.id === addedId)?.catalogueVariantId;
  return variant ? entries.filter((e) => e.id !== addedId && e.catalogueVariantId === variant).map((e) => twiceCardId(variant, addedId, e.id)) : [];
}

/** What an answer on a card did, for the message with Undo. */
export function answeredMessage(card: AttentionCard, patch: ItemPatch): string {
  if (patch === card.second?.patch) return 'Marked as given away';
  switch (card.kind) {
    case 'expires':
      return patch.archived_at ? 'Archived as expired' : 'Marked as used up';
    case 'lent':
      return 'Back in Have';
    case 'buyAgain':
      return 'Added to Want';
    default:
      return 'Opened today';
  }
}

/** What hiding a card did. Null when there's nothing to take back: news you've read. */
export function hiddenMessage(card: AttentionCard): string | null {
  if (card.kind === 'catalogued') return null;
  if (card.kind === 'twice') return 'Keeping both';
  return card.laterLabel === 'Still using it' ? 'Still using it' : 'Reminder hidden';
}

/** The change that takes an answer back: what those fields held before it. */
export function takeBackPatch(
  before: Pick<AttentionEntry, 'ownershipStatus' | 'usageStatus' | 'openedOn'> & {
    onList: boolean;
    archivedAt: string | null;
    archiveReason: ItemPatch['archive_reason'];
    archiveNote: string | null;
    lentTo: string | null;
    remindOn: string | null;
  },
  patch: ItemPatch,
): ItemPatch {
  const held: ItemPatch = {
    ownership_status: before.ownershipStatus,
    usage_status: before.usageStatus,
    opened_on: before.openedOn,
    on_list: before.onList,
    archived_at: before.archivedAt,
    archive_reason: before.archiveReason,
    archive_note: before.archiveNote,
    lent_to: before.lentTo,
    remind_on: before.remindOn,
  };
  return Object.fromEntries(Object.entries(held).filter(([k]) => k in patch)) as ItemPatch;
}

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
  /** What's happening in two or three words, shown big on Home: "Expires in 3 weeks", "Opened yet?". */
  headline: string;
  /** The product's short name for the line under the headline (shortName). */
  name: string;
  imageUrl: string | null;
  category: ProductCategory;
  /** What the main button does: save a patch, or (open) go to the product. */
  action: { label: string; patch: ItemPatch; open?: boolean; combine?: { dropId: string; loses: string } };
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
/** "Now public" shows for two weeks after an admin publishes it. */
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

type Shaded = { name: string; brand?: string; variant?: string | null };
/** ", Hope" when `others` has the same product in another shade or size; with only one it's noise. */
export const whichShade = (e: Shaded, others: readonly Shaded[]): string =>
  e.variant && others.some((o) => o.name === e.name && o.brand === e.brand && o.variant !== e.variant) ? `, ${e.variant}` : '';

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

  // A product you added is now public: anyone can find it (D38, D88). Say so once.
  const names = new Map(entries.map((e) => [e.id, e]));
  const active = entries.filter((e) => !e.archivedAt);
  const shadeOf = (e: AttentionEntry) => whichShade(e, active);
  const full = (e: AttentionEntry) => `${e.name}${shadeOf(e)}`;
  const about = (e: AttentionEntry) => ({ name: `${shortName(e.name)}${shadeOf(e)}`, imageUrl: e.imageUrl ?? null, category: e.category ?? 'other' });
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
      kicker: 'NOW PUBLIC',
      headline: 'Now public',
      ...about(e),
      title: `${full(e)} is now public`,
      body: 'Anyone can find it in search now, and see everyone’s ratings. Thanks for adding it.',
      action: { label: 'See it', patch: {}, open: true },
      // It's news, not a reminder: OK just closes it.
      laterLabel: 'OK',
    });
  }

  for (const e of entries) {
    if (e.archivedAt) {
      if (e.archiveReason === 'lent' && e.remindOn && e.remindOn <= today) {
        const since = -daysUntil(todayISO(new Date(e.archivedAt)), now);
        lent.push({
          id: `lent:${e.id}:${e.remindOn}`,
          kind: 'lent',
          itemId: e.id,
          itemVersion: e.version,
          short: 'lent',
          headline: e.lentTo ? `Still with ${e.lentTo}` : 'Still lent',
          ...about(e),
          kicker: since >= 28 ? `LENT · ${monthsIn(since) <= 1 ? 'A MONTH' : `${monthsIn(since)} MONTHS`} AGO` : 'LENT',
          title: `${e.lentTo ?? 'Someone'} has your ${full(e)}`,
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
              // Its own id before the date: Later then mustn't count as "Still using it" once it's
              // past its date (that answer shares `expires:` with the product page's black band).
              id: `${days < 0 ? 'expires' : 'expiresSoon'}:${e.id}:${best}`,
              kind: 'expires',
              itemId: e.id,
              itemVersion: e.version,
              short: tagFor(days),
              headline: days < 0 ? 'Past its date' : expiresInLabel(days),
              ...about(e),
              kicker: days < 0 ? 'EXPIRED' : 'EXPIRES SOON',
              title: days < 0 ? `${full(e)} is past its date` : `${full(e)} expires soon`,
              body: `Best before ${dateLabel(best)} · ${timeLeftLabel(days)}`,
              // Past its date: Toss it archives it as expired (D37); still using it just hides the card.
              action:
                days < 0
                  ? { label: 'Toss it', patch: archivePatch('expired', {}, now) }
                  : { label: 'Mark used up', patch: { ownership_status: 'finished', usage_status: null, finished_at: today } },
              laterLabel: days < 0 ? 'Still using it' : 'Later',
            },
          });
        }
      } else if (!e.openedOn && asksForDate(e.category) && (justBought.has(e.id) || e.usageStatus === 'using')) {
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
          title: bought ? `${full(e)} is here — opened it yet?` : `When did you open ${full(e)}?`,
          // The date alone gives no best-before date: how long it lasts once open is needed too.
          body: e.lastsMonths
            ? 'Add the date to get a reminder before it expires.'
            : 'For a reminder before it expires, add how long it lasts too, on its page.',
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
          title: `Used up ${full(e)} — buy it again?`,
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
    // In the same place, the one you've had longer: its dates, place on the shelf and Diary are the real ones.
    const [keep, drop] = [...list].sort(
      (a, b) => rank[a.ownershipStatus] - rank[b.ownershipStatus] || (a.createdAt ?? '').localeCompare(b.createdAt ?? ''),
    );
    if (!keep || !drop) continue;
    // Two of one product is a spare or two open ones (D127), nothing to ask about. Only one you
    // typed in under another name, that turned out to be this one, may be the same bottle twice.
    if (![keep, drop].some((e) => e.typedName && normalize(e.typedName) !== normalize(e.name))) continue;
    const as = (e: AttentionEntry) => (e.typedName && e.typedName !== e.name ? ` as “${e.typedName}”` : '');
    const places =
      keep.ownershipStatus === drop.ownershipStatus
        ? `Both in ${where[keep.ownershipStatus]}${as(drop)}`
        : `In ${where[keep.ownershipStatus]}${as(keep)}, and in ${where[drop.ownershipStatus]}${as(drop)}`;
    const used = Math.max(drop.timesUsedUp ?? 0, drop.ownershipStatus === 'finished' ? 1 : 0);
    twice.push({
      id: twiceCardId(variant, keep.id, drop.id),
      kind: 'twice',
      itemId: keep.id,
      itemVersion: keep.version,
      short: '×2',
      kicker: 'TWO OF THE SAME',
      headline: 'Two of the same',
      ...about(keep),
      title: `${keep.name}, twice`,
      body: `${places}. Make them one, or keep both if you have a spare or want another.`,
      action: {
        label: 'Make it one',
        patch: {},
        combine: {
          dropId: drop.id,
          loses: `One stays in ${where[keep.ownershipStatus]}, with the notes of both. The other leaves your products, with its Diary lines${used ? ` and its used-up count (${used === 1 ? 'once' : `${used} times`})` : ''}. You can’t undo this.`,
        },
      },
      laterLabel: 'Keep both',
    });
  }

  expiring.sort((a, b) => a.days - b.days);
  return [...twice, ...expiring.map((x) => x.card), ...catalogued, ...lent, ...buyAgain, ...openIt].filter((c) => !dismissed.has(c.id)).slice(0, MAX_CARDS);
}
