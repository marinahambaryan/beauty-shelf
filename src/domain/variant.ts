/**
 * Shade and size are two things (D76): a foundation comes in shade 120 and in 30 ml. They're
 * kept apart, and shown together as "120 · 30 ml". These helpers tell a size from a shade in
 * text that mixes them (a shop page, a pack read from a photo, older entries).
 */
const UNIT = String.raw`(?:ml|mL|l|g|kg|mg|oz|fl\.?\s?oz|floz|pcs?|pieces?)`;
const SIZE = new RegExp(String.raw`(?:^|\s|\(|·|,|/|-)(\d+(?:[.,]\d+)?\s?${UNIT})(?=$|\s|\)|·|,|/)`, 'i');
const ONLY_SIZE = new RegExp(String.raw`^\s*\d+(?:[.,]\d+)?\s?${UNIT}\s*$`, 'i');

/** "50 ml", "1.7 fl oz", "30g": just a size. */
export function isSize(text: string): boolean {
  return ONLY_SIZE.test(text);
}

/** Splits mixed text into a shade and a size: "Ruby Woo 3 g" → Ruby Woo + 3 g; "50 ml" → size only. */
export function splitVariant(text: string | null | undefined): { shade: string | null; size: string | null } {
  const t = (text ?? '').trim();
  if (!t) return { shade: null, size: null };
  if (isSize(t)) return { shade: null, size: t };
  const m = t.match(SIZE);
  if (!m || m.index === undefined) return { shade: t, size: null };
  const size = m[1]!.trim();
  const shade = (t.slice(0, m.index) + t.slice(m.index + m[0].length))
    .replace(/[·,/()\-\s]+$/u, '')
    .replace(/^[·,/()\-\s]+/u, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { shade: shade || null, size };
}

/** How the two read together: "120 · 30 ml". */
export function variantText(shade: string | null | undefined, size: string | null | undefined): string | null {
  const parts = [shade?.trim(), size?.trim()].filter((p): p is string => Boolean(p));
  return parts.length ? parts.join(' · ') : null;
}
