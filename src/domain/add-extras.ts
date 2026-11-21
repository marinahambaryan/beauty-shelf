import { z } from 'zod';

import { todayISO, type ItemPatch, type OwnershipStatus, type RepurchaseIntent } from '@/domain/library';
import { finishedDateSchema, openedDateSchema } from '@/domain/validation';

/**
 * The "Yours" part of Add it yourself: what you'd otherwise set on the product page right
 * after adding it. Which questions are asked depends on where it goes (Have, Empties, Want).
 */
export type AddExtras = {
  /** Have: not opened yet, opened today, or on a date typed as YYYY-MM-DD. */
  opened: 'no' | 'today' | 'date';
  openedOn: string;
  lastsMonths: number | null;
  /** The date printed on the pack, as that month's last day (D50). */
  packOn: string | null;
  /** Used up: today, about a week ago, or on a date typed as YYYY-MM-DD. */
  usedUp: 'today' | 'week' | 'date';
  finishedOn: string;
  again: RepurchaseIntent | null;
  rating: number | null;
};

export const NO_EXTRAS: AddExtras = {
  opened: 'no',
  openedOn: '',
  lastsMonths: null,
  packOn: null,
  usedUp: 'today',
  finishedOn: '',
  again: null,
  rating: null,
};

const daysAgo = (n: number, now: Date) => todayISO(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));

/**
 * The patch to apply to the new library item, or the field errors to show. Only answers that
 * belong to the chosen place count: switching from Empties to Have drops the rating.
 */
export function extrasPatch(
  status: OwnershipStatus,
  x: AddExtras,
  now: Date = new Date(),
): { patch: ItemPatch; errors: { openedOn?: string; finishedOn?: string } } {
  const patch: ItemPatch = {};
  const errors: { openedOn?: string; finishedOn?: string } = {};
  if (status === 'owned' && x.opened !== 'no') {
    if (x.opened === 'today') patch.opened_on = todayISO(now);
    else {
      const parsed = openedDateSchema.safeParse(x.openedOn);
      if (!parsed.success) errors.openedOn = parsed.error.issues[0]?.message;
      else if (!parsed.data) errors.openedOn = 'Enter the date you opened it.';
      else patch.opened_on = parsed.data;
    }
  }
  // How long it lasts and the date on the pack are worth keeping before it's opened (D50).
  if (status === 'owned') {
    if (x.lastsMonths) patch.lasts_months = x.lastsMonths;
    if (x.packOn) patch.pack_expires_on = x.packOn;
  }
  if (status === 'finished') {
    if (x.usedUp === 'week') patch.finished_at = daysAgo(7, now);
    else if (x.usedUp === 'date') {
      const parsed = finishedDateSchema.safeParse(x.finishedOn);
      if (!parsed.success) errors.finishedOn = parsed.error.issues[0]?.message;
      else if (parsed.data && parsed.data > todayISO(now)) errors.finishedOn = 'That date hasn’t happened yet.';
      else if (parsed.data) patch.finished_at = parsed.data;
    }
    if (x.again) patch.repurchase_intent = x.again;
    // Yes or Maybe puts it on your list, as Buy it again does (D42).
    if (x.again === 'yes' || x.again === 'unsure') patch.on_list = true;
    if (x.rating) patch.rating = x.rating;
  }
  return { patch, errors };
}

/**
 * A shop or brand page you found it on, typed or pasted. Blank is fine; "sephora.com/…"
 * gets https:// in front. Saved on the product and opened from its page.
 */
export const productLinkSchema = z
  .string()
  .trim()
  .transform((v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v))
  .refine((v) => v === '' || (v.length <= 2000 && /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v)), 'Use a full link, like https://shop.com/product.')
  .transform((v) => (v.length ? v : null));
