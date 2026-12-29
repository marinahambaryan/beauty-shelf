import { normalize } from './duplicates';
import { monthGrid } from './dates';
import { todayISO, type ProductCategory } from './library';
import { groupSame, splitHave, type Had } from './my-shelf';

/**
 * The Journal (D130): what you used on a day, with photos and a note. An entry has photos, products
 * or both. Days are the phone's own, as YYYY-MM-DD, and times HH:MM: they stay what they were
 * wherever you are later.
 */
export type JournalPin = {
  /** The entry's product (JournalProduct.id). It has one pin at most. */
  productId: string;
  /** From the photo's left and top edge, 0 to 1: the same spot at any size. */
  x: number;
  y: number;
};
/** A photo, or a video of up to 15 seconds. Both are in an entry's `photos`, in order. */
export type JournalPhoto = {
  id: string;
  kind: 'photo' | 'video';
  path: string;
  /** Videos only. */
  durationMs: number | null;
  /** Photos only. */
  pins: JournalPin[];
  width: number | null;
  height: number | null;
  /** Short-lived links; null when it couldn't be signed. A video's is the video itself. */
  url: string | null;
  /** The small copy, for the calendar and thumbnails; the photo itself when there's none. A video's still picture. */
  thumbUrl: string | null;
};
export type JournalProduct = {
  id: string;
  /** Null once it was removed from your products: then `kept` says what it was. */
  libraryItemId: string | null;
  kept: { brand: string; name: string; category: ProductCategory } | null;
};
export type JournalEntry = {
  id: string;
  day: string;
  time: string;
  note: string | null;
  photos: JournalPhoto[];
  products: JournalProduct[];
};

export const MAX_PHOTOS = 10;
export const NOTE_MAX = 280;

/** What the note's field shows after the entry is read again: the newer note, unless this one was changed here. */
export const noteAfterRead = (field: string, before: string, now: string) => (field.trim() === before.trim() ? now : field);
/** Nothing ticked or unticked, or it's back as it was. */
export const sameTicks = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((key) => b.has(key));
export const MAX_VIDEO_MS = 15_000;
/** Cameras stop a moment late: "15 seconds" is often 15.1. */
const VIDEO_GRACE_MS = 500;
export const videoTooLong = (ms: number) => ms > MAX_VIDEO_MS + VIDEO_GRACE_MS;

type Kind = Pick<JournalPhoto, 'kind'>;
/** What to draw where it stands still. */
export const stillOf = (p: Pick<JournalPhoto, 'kind' | 'url' | 'thumbUrl'>) => (p.kind === 'video' ? p.thumbUrl : p.url);
/** "0:12" */
export function clock(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
/** "2 photos and 1 video" */
export function mediaLabel(items: readonly Kind[]): string {
  const videos = items.filter((i) => i.kind === 'video').length;
  const photos = items.length - videos;
  return [photos && `${photos} ${photos === 1 ? 'photo' : 'photos'}`, videos && `${videos} ${videos === 1 ? 'video' : 'videos'}`].filter(Boolean).join(' and ');
}

// ---------------------------------------------------------------------------
// Days, weeks and months
// ---------------------------------------------------------------------------
const parse = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
};
const words = (iso: string, options: Intl.DateTimeFormatOptions) => parse(iso).toLocaleDateString('en-GB', options);

export function addDays(iso: string, days: number): string {
  const d = parse(iso);
  return todayISO(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
}

/** The seven days of the week a day is in, Monday first. */
export function weekOf(iso: string): string[] {
  const back = (parse(iso).getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(iso, i - back));
}

/** "2026-12" */
export const monthOf = (iso: string) => iso.slice(0, 7);
export function addMonths(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return monthOf(todayISO(new Date(y, m - 1 + by, 1)));
}
/** The month's rows, Monday first, null for the blanks. */
export function monthRows(month: string): (string | null)[][] {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return monthGrid(y, m - 1);
}
/** From the first day up to, not with, the first of the next month. */
export const monthRange = (month: string) => ({ from: `${month}-01`, before: `${addMonths(month, 1)}-01` });

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** "December", or "December 2025" in another year. */
export function monthTitle(month: string, today: string): string {
  const name = words(`${month}-01`, { month: 'long' });
  return month.slice(0, 4) === today.slice(0, 4) ? name : `${name} ${month.slice(0, 4)}`;
}

/** "Sun 27 Dec", with the year when it isn't this one. */
export function dayLabel(iso: string, today: string): string {
  // Put together by hand: some phones write a comma after the weekday, others don't.
  const label = `${words(iso, { weekday: 'short' })} ${parse(iso).getDate()} ${words(iso, { month: 'short' }).slice(0, 3)}`;
  return iso.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${iso.slice(0, 4)}`;
}

/** Over a day: "Today" with its date beside it, or just the date. */
export const dayTitle = (day: string, today: string): { title: string; date: string | null } =>
  day === today ? { title: 'Today', date: dayLabel(day, today) } : { title: dayLabel(day, today), date: null };

export const addTitle = (day: string, today: string) => `Add to ${day === today ? 'today' : dayLabel(day, today)}`;
/** "Sun 27 Dec, 19:40" */
export const entryWhen = (e: Pick<JournalEntry, 'day' | 'time'>, today: string) => `${dayLabel(e.day, today)}, ${e.time}`;

/** The clock now, as HH:MM. */
export const timeNow = (now = new Date()) => `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

export type Shown = 'week' | 'month';

/**
 * The day to open after moving a week or month: today where it is, else the last day with
 * something saved, else the last day. Null when there's nothing there yet (coming days).
 */
export function dayAfterMoving(from: string, by: 1 | -1, shown: Shown, today: string, saved: (day: string) => boolean): string | null {
  const days = shown === 'week' ? weekOf(addDays(from, 7 * by)) : monthRows(addMonths(monthOf(from), by)).flat().filter((d) => d !== null);
  if (days.includes(today)) return today;
  if (days[0]! > today) return null;
  return [...days].reverse().find(saved) ?? days.at(-1)!;
}

/** The months to read for what the calendar shows. */
export const monthsShown = (day: string, shown: Shown): string[] => (shown === 'month' ? [monthOf(day)] : [...new Set(weekOf(day).map(monthOf))]);

// ---------------------------------------------------------------------------
// Times of day
// ---------------------------------------------------------------------------
export function partOf(time: string): 'Morning' | 'Afternoon' | 'Evening' | 'Night' {
  const hour = Number(time.slice(0, 2));
  // After midnight is still the night before.
  if (hour < 4) return 'Night';
  if (hour < 12) return 'Morning';
  if (hour < 17) return 'Afternoon';
  return hour < 22 ? 'Evening' : 'Night';
}

/** The two times you do your face: what "Same as last evening" goes by. */
export type Session = 'morning' | 'evening';
export const sessionOf = (time: string): Session => {
  const hour = Number(time.slice(0, 2));
  return hour >= 4 && hour < 15 ? 'morning' : 'evening';
};
export const sameLabel = (session: Session) => `Same as last ${session}`;

/** The latest one before this moment, at the same time of day, that had products. */
export function lastLike<T extends Pick<JournalEntry, 'id' | 'day' | 'time' | 'products'>>(
  entries: readonly T[],
  at: { day: string; time: string; id?: string },
): T | null {
  const moment = `${at.day} ${at.time}`;
  return (
    entries
      .filter((e) => e.id !== at.id && `${e.day} ${e.time}` <= moment && sessionOf(e.time) === sessionOf(at.time) && e.products.some((p) => p.libraryItemId))
      .sort((a, b) => `${b.day} ${b.time}`.localeCompare(`${a.day} ${a.time}`))[0] ?? null
  );
}

// ---------------------------------------------------------------------------
// What a day shows
// ---------------------------------------------------------------------------
export const byTime = (a: Pick<JournalEntry, 'day' | 'time' | 'id'>, b: Pick<JournalEntry, 'day' | 'time' | 'id'>) =>
  `${a.day} ${a.time} ${a.id}`.localeCompare(`${b.day} ${b.time} ${b.id}`);

export function entriesByDay<T extends Pick<JournalEntry, 'id' | 'day' | 'time'>>(entries: readonly T[]): Map<string, T[]> {
  const days = new Map<string, T[]>();
  for (const e of [...entries].sort(byTime)) days.set(e.day, [...(days.get(e.day) ?? []), e]);
  return days;
}

/** A day's circle: its latest photo, else two of its products, else nothing. */
export type DayCell = { kind: 'photo'; photo: JournalPhoto } | { kind: 'products'; products: JournalProduct[] } | { kind: 'empty' };
export function dayCell(entries: readonly JournalEntry[] | undefined): DayCell {
  if (!entries?.length) return { kind: 'empty' };
  const latest = [...entries].sort(byTime).reverse();
  const photo = latest.find((e) => e.photos.length)?.photos[0];
  if (photo) return { kind: 'photo', photo };
  return { kind: 'products', products: latest[0]!.products.slice(0, 2) };
}

/** What a screen reader says for a day: "Sunday 27 December, today, 2 entries". */
export function dayCellLabel(day: string, today: string, count: number): string {
  const date = words(day, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  const saved = day > today ? 'still to come' : count === 0 ? 'nothing saved' : `${count} ${count === 1 ? 'entry' : 'entries'}`;
  return [date, day === today ? 'today' : null, saved].filter(Boolean).join(', ');
}

export const productsLabel = (n: number) => (n ? `${n} ${n === 1 ? 'product' : 'products'}` : 'No products');

/** A product of an entry, ready to draw. */
export type Used = {
  key: string;
  /** Opens its page; null once it isn't in your products. */
  libraryItemId: string | null;
  brand: string;
  name: string;
  variant: string | null;
  category: ProductCategory;
  imageUrl: string | null;
  own: boolean;
};
type InLibrary = { id: string; brand: string; name: string; variant: string | null; category: ProductCategory; imageUrl: string | null; ownPhoto: boolean };

/** An entry's products with their pictures. One removed from your products keeps its name and is drawn. */
export function usedIn(products: readonly JournalProduct[], library: ReadonlyMap<string, InLibrary>): Used[] {
  return products.flatMap((p): Used[] => {
    const e = p.libraryItemId ? library.get(p.libraryItemId) : undefined;
    if (e) return [{ key: p.id, libraryItemId: e.id, brand: e.brand, name: e.name, variant: e.variant, category: e.category, imageUrl: e.imageUrl, own: e.ownPhoto }];
    return p.kept ? [{ key: p.id, libraryItemId: null, ...p.kept, variant: null, imageUrl: null, own: false }] : [];
  });
}

/** On a shelf of their own when there are many: skin care on one, the rest on the other. */
export function twoShelves<T extends { category: ProductCategory }>(items: readonly T[], most: number): T[][] {
  if (items.length <= most) return items.length ? [[...items]] : [];
  const care = items.filter((i) => i.category === 'skincare' || i.category === 'body');
  const rest = items.filter((i) => !care.includes(i));
  // One would be almost empty, or both still too long: half and half reads better.
  if (Math.min(care.length, rest.length) < 2) {
    const half = Math.ceil(items.length / 2);
    return [items.slice(0, half), items.slice(half)];
  }
  return [care, rest];
}

/** "Used on 4 days in December", for the latest month it was used in. Null when it never was. */
export function usedOnLabel(days: readonly string[], today: string): string | null {
  const all = [...new Set(days)].sort();
  const latest = all.at(-1);
  if (!latest) return null;
  const month = monthOf(latest);
  const n = all.filter((d) => monthOf(d) === month).length;
  return `Used on ${n} ${n === 1 ? 'day' : 'days'} in ${monthTitle(month, today)}`;
}

// ---------------------------------------------------------------------------
// Choosing products
// ---------------------------------------------------------------------------
export const PLACES = ['skin', 'cheeks', 'eyes', 'brows', 'lips'] as const;
export type Place = (typeof PLACES)[number];
export const placeLabel: Record<Place, string> = { skin: 'Skin', cheeks: 'Cheeks', eyes: 'Eyes', brows: 'Brows', lips: 'Lips' };

/**
 * Where a product goes. The catalogue only knows "Makeup" and "Skincare", so the rest comes from
 * the product's name. One that says nothing about it is found under All.
 */
export function placesOf({ category, name }: { category: ProductCategory; name: string }): Place[] {
  const n = normalize(name);
  const lips = /\blips?\b|\blip(stick|gloss|liner|balm)|\bgloss\b|\brouge\b/.test(n);
  if (category === 'skincare') return lips ? ['lips'] : /\beyes?\b/.test(n) ? ['skin', 'eyes'] : ['skin'];
  if (category === 'body') return ['skin'];
  if (category !== 'makeup') return [];
  const found = new Set<Place>();
  if (/\b(eye)?brows?\b/.test(n)) return ['brows'];
  if (lips) found.add('lips');
  if (/blush|bronz|contour|highlight|\bcheeks?\b/.test(n)) found.add('cheeks');
  if (/mascara|\blash(es)?\b|\beyes?\b|eyeshadow|eyeliner|\bshadow\b|\bkajal\b|\bkohl\b/.test(n) || (/\bliner\b/.test(n) && !lips)) found.add('eyes');
  if (/foundation|concealer|corrector|primer|cushion|\bbb\b|\bcc\b|skin tint|setting spray/.test(n) || (/powder/.test(n) && !found.size)) found.add('skin');
  if (/\btint\b/.test(n) && !found.size) found.add('lips');
  return PLACES.filter((p) => found.has(p));
}

type Usable = Had & { finishedAt: string | null };

/** You could have used it that day: you have it, or used it up or put it away on that day or later. */
export function usableOn(e: Usable, day: string): boolean {
  if (e.ownershipStatus === 'wishlist') return false;
  if (e.archivedAt && todayISO(new Date(e.archivedAt)) < day) return false;
  return e.ownershipStatus === 'owned' || Boolean(e.finishedAt && e.finishedAt >= day);
}

/** One product to tick, however many you have of it. */
export type Choice<T> = { key: string; entry: T; ids: string[]; group: 'routine' | 'open' | 'rest' };

/**
 * What to choose from on a day: your routine in its own order, what else is open, then spares and
 * what you've finished since. `linked` are already in the entry: they stay, wherever they are now.
 */
export function choicesFor<T extends Usable>(entries: readonly T[], routine: ReadonlySet<string>, day: string, linked: readonly string[] = []): Choice<T>[] {
  const place = [...routine];
  const out: Choice<T>[] = [];
  for (const [key, same] of groupSame(entries)) {
    const here = same.filter((e) => linked.includes(e.id) || usableOn(e, day));
    if (!here.length) continue;
    const spares = splitHave(here, routine).spares.flatMap((g) => g.items);
    const open = here.filter((e) => e.ownershipStatus === 'owned' && !e.archivedAt && !spares.includes(e));
    const shelved = here.find((e) => routine.has(e.id));
    const front = shelved ?? open[0] ?? here.find((e) => linked.includes(e.id)) ?? spares[0] ?? here[0]!;
    out.push({ key, entry: front, ids: here.map((e) => e.id), group: shelved ? 'routine' : open.length ? 'open' : 'rest' });
  }
  const order = { routine: 0, open: 1, rest: 2 };
  const named = (c: Choice<T>) => `${c.entry.brand} ${c.entry.name} ${c.entry.variant ?? ''}`;
  return out.sort(
    (a, b) =>
      order[a.group] - order[b.group] ||
      (a.group === 'routine' ? place.indexOf(a.entry.id) - place.indexOf(b.entry.id) : 0) ||
      (b.entry.openedOn ?? '').localeCompare(a.entry.openedOn ?? '') ||
      named(a).localeCompare(named(b)),
  );
}

/** The choices that stand for these products. */
export const choicesOf = (choices: readonly Choice<unknown>[], ids: readonly string[]): string[] =>
  choices.filter((c) => c.ids.some((id) => ids.includes(id))).map((c) => c.key);

/** What to save for the ticked ones: the very one that was in the entry before, else the one shown. */
export const idsToSave = (choices: readonly Choice<{ id: string }>[], ticked: ReadonlySet<string>, linked: readonly string[] = []): string[] =>
  choices.filter((c) => ticked.has(c.key)).map((c) => c.ids.find((id) => linked.includes(id)) ?? c.entry.id);

/** The button: "Save · 3", "Save without products", or null when there's nothing to save yet. */
export function saveLabel(products: number, photos: number): string | null {
  if (products) return `Save · ${products}`;
  return photos ? 'Save without products' : null;
}

/** What Delete takes with it. */
export function deleteBody(e: Pick<JournalEntry, 'photos' | 'note' | 'products'>): string {
  const some = (kind: JournalPhoto['kind']) => {
    const n = e.photos.filter((p) => p.kind === kind).length;
    return n ? (n === 1 ? `the ${kind}` : `the ${n} ${kind}s`) : null;
  };
  const lost = [some('photo'), some('video'), e.note ? 'your note' : null, e.products.length ? 'the list of products' : null].filter((x) => x !== null);
  const all = lost.length > 1 ? `${lost.slice(0, -1).join(', ')} and ${lost.at(-1)}` : (lost[0] ?? 'this');
  const list = all.charAt(0).toUpperCase() + all.slice(1);
  return `${list} will be deleted.${e.products.length ? ' The products stay on your shelf.' : ''}`;
}

// ---------------------------------------------------------------------------
// Pins on a photo
// ---------------------------------------------------------------------------
export type Box = { left: number; top: number; width: number; height: number };

/** Where the whole photo lies when it fills a frame from the top: its sides or its bottom may stick out. */
export function photoBox(photo: Pick<JournalPhoto, 'width' | 'height'>, frame: { width: number; height: number }): Box | null {
  if (!photo.width || !photo.height || !frame.width) return null;
  const scale = Math.max(frame.width / photo.width, frame.height / photo.height);
  const width = photo.width * scale;
  return { left: (frame.width - width) / 2, top: 0, width, height: photo.height * scale };
}
export const spotIn = (box: Box, at: { x: number; y: number }) => {
  const part = (v: number, all: number) => Math.min(1, Math.max(0, v / all));
  return { x: part(at.x - box.left, box.width), y: part(at.y - box.top, box.height) };
};
export const placeIn = (box: Box, spot: { x: number; y: number }) => ({ x: box.left + spot.x * box.width, y: box.top + spot.y * box.height });

/** The photos with this product's pin somewhere else, or nowhere. */
export const movePin = (photos: readonly JournalPhoto[], productId: string, to: { photoId: string; x: number; y: number } | null): JournalPhoto[] =>
  photos.map((p) => {
    const others = p.pins.filter((pin) => pin.productId !== productId);
    return { ...p, pins: to?.photoId === p.id ? [...others, { productId, x: to.x, y: to.y }] : others };
  });

/** What a product's row says while you choose one for a new pin: it has a pin already, and it would move. */
export function pinnedLabel(photos: readonly JournalPhoto[], photoId: string, productId: string): string | null {
  const at = photos.findIndex((p) => p.pins.some((pin) => pin.productId === productId));
  if (at < 0) return null;
  return photos[at]!.id === photoId ? 'Move here' : `Move from photo ${at + 1}`;
}

/** Makeup first: that's what you point at. */
export const forPins = <T extends { category: ProductCategory }>(used: readonly T[]): T[] => [
  ...used.filter((u) => u.category === 'makeup'),
  ...used.filter((u) => u.category !== 'makeup'),
];

export const pinHint = (pins: number) =>
  pins ? `${pins === 1 ? '1 product pinned.' : `${pins} products pinned.`} Tap a pin to take it off.` : 'Your lips for a gloss, your cheeks for a blush. Pins are optional.';
