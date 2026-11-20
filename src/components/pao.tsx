import Svg, { Path, Text as SvgText } from 'react-native-svg';

import { colors, fonts } from '@/theme/tokens';

/**
 * The open-jar symbol from the pack ("period after opening"): a jar with its lid lifted and
 * the months printed on it, "12M"; without months, an empty jar ("not set yet"). Decorative:
 * the control around it says "12 months".
 */
export function JarMark({ months, size = 44, color = colors.ink }: { months: number | null; size?: number; color?: string }) {
  const stroke = { stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" pointerEvents="none">
      <Path {...stroke} d="M7 16h26v16.5a3.5 3.5 0 0 1-3.5 3.5h-19A3.5 3.5 0 0 1 7 32.5z" />
      <Path {...stroke} d="M5.5 12.2 31.6 5.6l1.1 4.1L6.6 16.3z" />
      {months ? (
        <SvgText
          x={20}
          y={30.5}
          fill={color}
          fontFamily={fonts.bold}
          fontWeight="700"
          fontSize={months && months >= 10 ? 10 : 12}
          textAnchor="middle"
        >
          {`${months}M`}
        </SvgText>
      ) : null}
    </Svg>
  );
}
