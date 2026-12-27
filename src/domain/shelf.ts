import type { ProductCategory } from '@/domain/library';

/**
 * How wide each kind of container stands on the glass, in points (the drawn bottle's
 * body; see `SHAPES` in components/shelf.tsx). A lipstick is narrow, a body cream wide.
 */
export const bottleWidth: Record<ProductCategory, number> = {
  makeup: 20,
  skincare: 40,
  fragrance: 52,
  haircare: 34,
  body: 62,
  tools: 14,
  other: 38,
};

/** Breathing room each product gets on either side, in points. */
export const LEDGE_GAP = 30;
/** How much room one glass ledge offers: about six lipsticks, four bottles, three body creams. */
export const LEDGE_ROOM = 300;

export const footprint = (category: ProductCategory) => bottleWidth[category] + LEDGE_GAP;

/**
 * Puts products onto ledges in order, filling each by how much room they take rather
 * than a fixed count, so small makeup packs tighter than bottles. A full shelf of 18
 * usually needs three ledges; very wide products can spill onto a fourth rather than
 * being hidden. The last ledge never holds a lone product when the one above can spare one.
 */
export function packLedges<T extends { category: ProductCategory }>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  let used = LEDGE_ROOM;
  for (const item of items) {
    const w = footprint(item.category);
    if (used + w > LEDGE_ROOM) {
      out.push([]);
      used = 0;
    }
    (out[out.length - 1] as T[]).push(item);
    used += w;
  }
  const last = out[out.length - 1];
  const prev = out[out.length - 2];
  if (last && prev && last.length === 1 && prev.length > 1) last.unshift(prev.pop() as T);
  return out;
}

/** Measured widths of the handwriting (Caveat), in hundredths of the font size. */
const WIDTHS: Record<string, number> = {
  a: 44, b: 43, c: 35, d: 39, e: 32, f: 29, g: 35, h: 46, i: 19, j: 20, k: 36, l: 17, m: 56,
  n: 45, o: 35, p: 37, q: 37, r: 36, s: 34, t: 33, u: 37, v: 33, w: 51, x: 34, y: 34, z: 31,
  ' ': 24, '.': 19, ',': 19, '!': 21, "'": 11, '’': 14, '-': 32, M: 72, W: 72,
};
/** Other capitals and digits, then anything else: accents, other alphabets, emoji. */
const charWidth = (c: string) => (WIDTHS[c] ?? (/[A-Z0-9]/.test(c) ? 52 : 60)) / 100;

/** How many lines a text takes in handwriting this size; a word wider than the line breaks. */
export function noteLines(note: string, width: number, fontSize: number): number {
  const wide = (t: string) => [...t].reduce((n, c) => n + charWidth(c), 0) * fontSize;
  let lines = 1;
  let used = 0;
  for (const word of note.trim().split(/\s+/)) {
    const w = wide(word);
    const gap = used ? wide(' ') : 0;
    if (used + gap + w <= width) {
      used += gap + w;
      continue;
    }
    if (used) lines += 1;
    lines += Math.max(0, Math.ceil(w / width) - 1);
    used = w > width ? w % width : w;
  }
  return lines;
}

/** Longer than this, a note is never written at full size. */
const SHORT_NOTE = 14;
const FULL_SIZE = 23;
const SMALLER = [19, 17, 15, 13] as const;
/** The room over a ledge for the words of a note, above its arrow. */
const NOTE_ROOM = 56;
/** What a note may take of a neighbour's column when that one has no note, and of the page margin. */
const SPILL = 14;
const MARGIN = 8;
/** Kept free on both sides: tilted handwriting reaches past its line. */
export const NOTE_PAD = 3;

export type PlacedNote = { left: number; width: number; fontSize: number; lineHeight: number; lines: number; full: boolean };

/**
 * The handwriting for one note: the largest that fits it whole, a short one at full size on one
 * line. In a narrow place the smallest takes the lines it needs. `grows`: the phone's text size.
 */
export function fitNote(note: string, room: number, grows = 1): Omit<PlacedNote, 'left' | 'width'> {
  const words = note.trim().split(/\s+/);
  const lines = (size: number) => noteLines(note, room, size * grows);
  if (note.length <= SHORT_NOTE && lines(FULL_SIZE) === 1) return { fontSize: FULL_SIZE, lineHeight: FULL_SIZE + 1, lines: 1, full: true };
  for (const fontSize of SMALLER) {
    const lineHeight = fontSize + 1;
    const n = lines(fontSize);
    if (n * lineHeight * grows <= NOTE_ROOM && words.every((w) => noteLines(w, room, fontSize * grows) === 1)) return { fontSize, lineHeight, lines: n, full: false };
  }
  return { fontSize: 13, lineHeight: 14, lines: lines(13), full: false };
}

/**
 * Where the notes over a ledge go. Each keeps to its own column, and spills over only where the
 * next product has no note, so two never run into each other. `extra`: how much taller the room
 * over the ledge has to be than usual, when long notes stand side by side.
 */
export function placeNotes(notes: readonly (string | null | undefined)[], width: number, grows = 1): { notes: (PlacedNote | null)[]; extra: number } {
  const column = width / Math.max(notes.length, 1);
  const spill = (i: number) => (i < 0 || i >= notes.length ? MARGIN : notes[i] ? 0 : SPILL);
  const placed = notes.map((note, i) => {
    if (!note) return null;
    const left = column * i - spill(i - 1);
    const wide = column * (i + 1) + spill(i + 1) - left;
    // On a ledge with one or two products a note stays over its own.
    const w = Math.min(wide, 150);
    return { left: left + (wide - w) / 2, width: w, ...fitNote(note, w - NOTE_PAD * 2, grows) };
  });
  const tallest = Math.max(0, ...placed.map((p) => (p && !p.full ? p.lines * p.lineHeight * grows : 0)));
  return { notes: placed, extra: Math.max(0, Math.ceil(tallest - NOTE_ROOM)) };
}
