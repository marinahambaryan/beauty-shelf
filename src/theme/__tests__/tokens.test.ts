import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { colors, stone, text, type } from '../tokens';

const ROOT = join(__dirname, '..', '..');
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : files(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('design tokens (D40)', () => {
  test('screens and components use colour tokens, not hex values', () => {
    const offenders = [...files(join(ROOT, 'app')), ...files(join(ROOT, 'components'))].flatMap((path) =>
      (readFileSync(path, 'utf8').match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b(?![0-9a-f])/gi) ?? []).map(
        (hex) => `${path.slice(ROOT.length + 1)}: ${hex}`,
      ),
    );
    expect(offenders).toEqual([]);
  });

  test('the stone greys go from light to dark', () => {
    const lightness = Object.values(stone).map((hex) => parseInt(hex.slice(1, 3), 16));
    expect([...lightness].sort((a, b) => b - a)).toEqual(lightness);
  });

  test('every AppText variant is built on a text style', () => {
    for (const [name, style] of Object.entries(type)) {
      expect(style.color).toBeTruthy();
      expect(Object.values(text).some((t) => t.fontFamily === style.fontFamily && t.fontSize === style.fontSize)).toBe(true);
      expect(name).toBeTruthy();
    }
    expect(colors.inkSoft).toBe('#626262');
  });
});
