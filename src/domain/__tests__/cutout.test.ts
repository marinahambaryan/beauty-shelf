import { cutOut } from '../../../supabase/functions/_shared/cutout';

type Rgb = [number, number, number];
const WHITE: Rgb = [250, 250, 250];

/** A w×h picture on `bg`, with rectangles painted on it. */
function picture(w: number, h: number, bg: Rgb, rects: { x: number; y: number; w: number; h: number; c: Rgb }[] = []) {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) px.set([...bg, 255], i * 4);
  for (const r of rects) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) px.set([...r.c, 255], (y * w + x) * 4);
  }
  return px;
}

describe('cutOut (D85)', () => {
  it('takes a bottle off a white background and trims it to stand on the glass', () => {
    const px = picture(400, 400, WHITE, [
      { x: 160, y: 80, w: 80, h: 260, c: [200, 60, 90] },
      { x: 180, y: 50, w: 40, h: 30, c: [30, 30, 30] },
    ]);
    const cut = cutOut(px, 400, 400);
    if (!cut.ok) throw new Error(cut.reason);
    // 80 wide plus a little air; from just above the cap to the bottle's base, no air below.
    expect(cut.width).toBeGreaterThan(80);
    expect(cut.width).toBeLessThan(110);
    expect(cut.height).toBe(340 - 50 + Math.round(290 * 0.02));
    // Corners are clear; the middle of the bottle is solid.
    expect(cut.rgba[3]).toBe(0);
    const mid = ((cut.height - 50) * cut.width + Math.floor(cut.width / 2)) * 4;
    expect(Array.from(cut.rgba.slice(mid, mid + 4))).toEqual([200, 60, 90, 255]);
  });

  it('keeps a white label inside the outline', () => {
    const px = picture(400, 400, WHITE, [
      { x: 150, y: 60, w: 100, h: 280, c: [20, 60, 120] },
      { x: 170, y: 150, w: 60, h: 60, c: WHITE },
    ]);
    const cut = cutOut(px, 400, 400);
    if (!cut.ok) throw new Error(cut.reason);
    const pad = Math.round(280 * 0.04);
    const inLabel = ((150 - 60 + pad + 30) * cut.width + (170 - 150 + pad + 30)) * 4;
    expect(cut.rgba[inLabel + 3]).toBe(255);
  });

  it('keeps a white pump on a white page (a clean backdrop gets a tight tolerance)', () => {
    const px = picture(400, 400, [252, 252, 252], [
      { x: 160, y: 120, w: 80, h: 230, c: [40, 140, 60] },
      { x: 185, y: 60, w: 30, h: 60, c: [236, 236, 236] },
    ]);
    const cut = cutOut(px, 400, 400);
    if (!cut.ok) throw new Error(cut.reason);
    // From the top of the pump to the base: 290 tall plus a little air on top.
    expect(cut.height).toBeGreaterThanOrEqual(290);
  });

  it('leaves busy backgrounds as Polaroids', () => {
    const px = picture(400, 400, WHITE, [
      { x: 0, y: 0, w: 200, h: 400, c: [120, 90, 60] },
      { x: 220, y: 80, w: 80, h: 260, c: [200, 60, 90] },
    ]);
    expect(cutOut(px, 400, 400)).toEqual({ ok: false, reason: 'busy' });
  });

  it('notices when almost nothing is left (a white tube on white)', () => {
    const px = picture(400, 400, WHITE, [{ x: 190, y: 190, w: 20, h: 20, c: [40, 40, 40] }]);
    expect(cutOut(px, 400, 400)).toEqual({ ok: false, reason: 'too_little' });
  });

  it('leaves sets and a bottle beside its box as Polaroids', () => {
    const px = picture(400, 400, WHITE, [
      { x: 60, y: 80, w: 100, h: 260, c: [200, 60, 90] },
      { x: 220, y: 100, w: 110, h: 240, c: [60, 60, 160] },
    ]);
    expect(cutOut(px, 400, 400)).toEqual({ ok: false, reason: 'several' });
  });

  it('leaves very wide products and tiny photos as Polaroids', () => {
    expect(cutOut(picture(600, 300, WHITE, [{ x: 40, y: 120, w: 520, h: 120, c: [90, 40, 40] }]), 600, 300)).toEqual({
      ok: false,
      reason: 'wide',
    });
    expect(cutOut(picture(200, 150, WHITE, [{ x: 80, y: 30, w: 40, h: 100, c: [90, 40, 40] }]), 200, 150)).toEqual({
      ok: false,
      reason: 'small',
    });
  });

  it('works on a coloured background too', () => {
    const px = picture(400, 400, [235, 205, 210], [{ x: 150, y: 60, w: 100, h: 300, c: [30, 30, 30] }]);
    expect(cutOut(px, 400, 400).ok).toBe(true);
  });
});
