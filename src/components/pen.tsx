import Svg, { G, Path } from 'react-native-svg';

import { colors } from '@/theme/tokens';

/** The Journal's plus and the ring round the chosen day, drawn by hand with the same pen (D130). */
const PLUS = ['M52 6C49 22 53 38 50 54 48 69 51 82 47 95', 'M6 54C22 48 36 53 52 49 68 46 80 49 95 44'];

/** A loop that overshoots where it began, at the top left. */
const LOOP = Array.from({ length: 73 }, (_, i) => {
  const t = i / 72;
  const a = ((-112 - 385 * t) * Math.PI) / 180;
  const r = 69 * (1 + 0.025 * Math.sin(2 * a + 0.6) + 0.015 * Math.sin(3 * a + 2)) + 11 * t;
  return `${i ? 'L' : 'M'}${(50.5 + r * Math.cos(a)).toFixed(1)} ${(50.5 + r * Math.sin(a)).toFixed(1)}`;
}).join('');

const pen = { stroke: colors.inkHand, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };

/** The plus in its circle. Small, its lines are drawn thicker, so they look the same weight. */
export function PenPlus({ size, small = false }: { size: number; small?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="-45 -45 190 190" pointerEvents="none">
      <Path {...pen} strokeWidth={small ? 9 : 5} d={LOOP} />
      {PLUS.map((d) => (
        <Path key={d} {...pen} strokeWidth={small ? 10 : 5} d={d} />
      ))}
    </Svg>
  );
}

/** Just the circle, round the day you're on. */
export function PenRing({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="6 6 179 179" pointerEvents="none">
      <G x={45} y={45}>
        <Path {...pen} strokeWidth={6.5} d={LOOP} />
      </G>
    </Svg>
  );
}
