// Takes a shop's product photo off its plain background, for the person's own shelf (D85).
// Pure: RGBA pixels in, RGBA pixels out, so the app's tests run it too. Used by the cut-out
// function. Only clean packshots qualify; anything doubtful says why and stays a Polaroid.

export type CutReason =
  /** Too small to stand as a bottle without looking rough. */
  | 'small'
  /** The edges aren't one plain colour: a hand, a bathroom, props. */
  | 'busy'
  /** Almost nothing was left: likely a white product on white. */
  | 'too_little'
  /** Almost nothing was removed. */
  | 'too_much'
  /** What's left is in scattered bits, not one product. */
  | 'pieces'
  /** Two or more products side by side: a set, or a bottle with its box. */
  | 'several'
  /** Much wider than tall: a palette, a row of minis. */
  | 'wide';

export type Cut =
  | { ok: true; rgba: Uint8ClampedArray; width: number; height: number }
  | { ok: false; reason: CutReason };

/**
 * How far (RGB distance) a pixel may be from the background colour and still be background: at
 * most this, for a noisy or slightly uneven backdrop. A clean one gets a much tighter tolerance
 * (see `tol` below), so a white pump or cap on a white page isn't taken for background.
 */
const TOLERANCE = 38;
/** The tightest tolerance, for a perfectly even backdrop: JPEG noise alone. */
const MIN_TOLERANCE = 10;
/** Share of edge pixels that must be close to the background colour. */
const PLAIN_EDGES = 0.9;
const MIN_LONG_EDGE = 280;
const MIN_SHORT_EDGE = 160;

// Indexing is always in range here; `?? 0` only satisfies the type checker.
const dist2 = (p: ArrayLike<number>, i: number, c: readonly number[]) => {
  const r = (p[i] ?? 0) - (c[0] ?? 0);
  const g = (p[i + 1] ?? 0) - (c[1] ?? 0);
  const b = (p[i + 2] ?? 0) - (c[2] ?? 0);
  return r * r + g * g + b * b;
};

function median(values: number[]) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? 0;
}

export function cutOut(rgba: ArrayLike<number>, width: number, height: number): Cut {
  const w = width;
  const h = height;
  if (Math.max(w, h) < MIN_LONG_EDGE || Math.min(w, h) < MIN_SHORT_EDGE) return { ok: false, reason: 'small' };
  const n = w * h;
  const wide2 = TOLERANCE * TOLERANCE;

  // 1. The background colour: the median of the edge pixels, which must nearly all be close to it.
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  const bg = [0, 1, 2].map((c) => median(edge.map((p) => rgba[p * 4 + c] ?? 0)));
  const plain = edge.filter((p) => dist2(rgba, p * 4, bg) <= wide2).length / edge.length;
  if (plain < PLAIN_EDGES) return { ok: false, reason: 'busy' };
  // How much the backdrop itself varies: most of its edge pixels are within this of its colour.
  // The flood takes only that much (plus a margin), so light parts of the product survive.
  const spread = Math.sqrt(
    edge
      .map((p) => dist2(rgba, p * 4, bg))
      .filter((d) => d <= wide2)
      .sort((a, b) => a - b)[Math.floor(edge.length * PLAIN_EDGES * 0.95)] ?? wide2,
  );
  const tol = Math.min(TOLERANCE, Math.max(MIN_TOLERANCE, spread * 2 + 6));
  const tol2 = tol * tol;

  // 2. Flood the background in from the edges. Background-coloured areas the flood can't reach
  //    (a white label inside the outline) stay part of the product.
  const isBg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const flood = (q: number) => {
    if (!isBg[q] && dist2(rgba, q * 4, bg) <= tol2) {
      isBg[q] = 1;
      queue[tail++] = q;
    }
  };
  for (const p of edge) {
    if (!isBg[p] && dist2(rgba, p * 4, bg) <= tol2) {
      isBg[p] = 1;
      queue[tail++] = p;
    }
  }
  while (head < tail) {
    const p = queue[head++] ?? 0;
    const x = p % w;
    if (x > 0) flood(p - 1);
    if (x < w - 1) flood(p + 1);
    if (p >= w) flood(p - w);
    if (p < n - w) flood(p + w);
  }

  // 3. What's left, in connected pieces.
  const label = new Int32Array(n);
  const sizes: number[] = [0];
  const join = (q: number, id: number) => {
    if (!isBg[q] && !label[q]) {
      label[q] = id;
      queue[tail++] = q;
    }
  };
  let kept = 0;
  for (let s = 0; s < n; s++) {
    if (isBg[s] || label[s]) continue;
    const id = sizes.length;
    let size = 0;
    head = 0;
    tail = 0;
    queue[tail++] = s;
    label[s] = id;
    while (head < tail) {
      const p = queue[head++] ?? 0;
      size++;
      const x = p % w;
      if (x > 0) join(p - 1, id);
      if (x < w - 1) join(p + 1, id);
      if (p >= w) join(p - w, id);
      if (p < n - w) join(p + w, id);
    }
    sizes.push(size);
    kept += size;
  }
  if (kept / n < 0.05) return { ok: false, reason: 'too_little' };
  if (kept / n > 0.9) return { ok: false, reason: 'too_much' };
  const largest = sizes.reduce((a, b) => (b > a ? b : a), 0);
  if (sizes.filter((s) => s >= largest * 0.25).length >= 2) return { ok: false, reason: 'several' };
  if (largest / kept < 0.6) return { ok: false, reason: 'pieces' };

  // 4. Drop specks (dust, stray text far from the product); keep caps and labels.
  const keep = sizes.map((s) => s >= largest * 0.03);
  let left = w;
  let right = -1;
  let top = h;
  let bottom = -1;
  for (let p = 0; p < n; p++) {
    if (!label[p] || !keep[label[p] ?? 0]) continue;
    const x = p % w;
    const y = (p - x) / w;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  const bw = right - left + 1;
  const bh = bottom - top + 1;
  if (bw >= w * 0.98 && bh >= h * 0.98) return { ok: false, reason: 'too_much' };
  if (largest / (bw * bh) < 0.25) return { ok: false, reason: 'pieces' };
  if (bw / bh > 2.4) return { ok: false, reason: 'wide' };

  // 5. Trim to the product, with a little air at the sides and top and none below, so it
  //    stands on the glass. Edge pixels fade by how close they are to the background.
  const pad = Math.round(Math.max(bw, bh) * 0.02); // same as the admin console and the phone (D89)
  const x0 = Math.max(0, left - pad);
  const x1 = Math.min(w - 1, right + pad);
  const y0 = Math.max(0, top - pad);
  const ow = x1 - x0 + 1;
  const oh = bottom - y0 + 1;
  const out = new Uint8ClampedArray(ow * oh * 4);
  const soft = tol * 2.5;
  for (let y = y0; y <= bottom; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = y * w + x;
      const o = ((y - y0) * ow + (x - x0)) * 4;
      if (!label[p] || !keep[label[p] ?? 0]) continue;
      out[o] = rgba[p * 4] ?? 0;
      out[o + 1] = rgba[p * 4 + 1] ?? 0;
      out[o + 2] = rgba[p * 4 + 2] ?? 0;
      const byBg = (x > 0 && isBg[p - 1]) || (x < w - 1 && isBg[p + 1]) || (y > 0 && isBg[p - w]) || (y < h - 1 && isBg[p + w]);
      out[o + 3] = byBg ? Math.min(255, Math.round((255 * Math.sqrt(dist2(rgba, p * 4, bg))) / soft)) : 255;
    }
  }
  return { ok: true, rgba: out, width: ow, height: oh };
}
