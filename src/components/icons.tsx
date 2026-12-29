import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '@/theme/tokens';

export type IconName =
  | 'home'
  | 'book'
  | 'search'
  | 'profile'
  | 'edit'
  | 'pin'
  | 'back'
  | 'close'
  | 'plus'
  | 'minus'
  | 'target'
  | 'play'
  | 'trash'
  | 'grip'
  | 'check'
  | 'camera'
  | 'photos'
  | 'chevronRight'
  | 'chevronDown'
  | 'clock'
  | 'hourglass'
  | 'settings'
  | 'more'
  | 'shelf'
  | 'up'
  | 'down'
  | 'star'
  | 'globe'
  | 'list'
  | 'menu'
  | 'sort'
  | 'sliders'
  | 'jar'
  | 'repeat'
  | 'link'
  | 'lock'
  | 'external'
  | 'arrowRight'
  | 'usedUp'
  | 'archive'
  | 'info'
  | 'flag'
  | 'have'
  | 'drawer'
  | 'never'
  | 'want'
  | 'empties'
  | 'catMakeup'
  | 'catSkincare'
  | 'catHaircare'
  | 'catBody'
  | 'catFragrance'
  | 'catTools'
  | 'catOther';

/**
 * Line icons drawn on a 24-unit grid, matching the design canvas. Decorative: the
 * pressable around an icon always carries the accessibility label.
 */
export function Icon({
  name,
  size = 24,
  color = colors.ink,
  strokeWidth = 1.8,
  filled = false,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  filled?: boolean;
}) {
  const stroke = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" pointerEvents="none">
      {name === 'home' ? (
        <Path {...stroke} d="M4 10.3 12 4l8 6.3V19a1.5 1.5 0 0 1-1.5 1.5h-4V15a2.5 2.5 0 0 0-5 0v5.5h-4A1.5 1.5 0 0 1 4 19z" />
      ) : name === 'book' ? (
        <>
          <Path {...stroke} d="M12 6.6C10.2 5.3 7.6 4.8 4 5v13.2c3.6-.2 6.2.3 8 1.6 1.8-1.3 4.4-1.8 8-1.6V5c-3.6-.2-6.2.3-8 1.6z" />
          <Path {...stroke} d="M12 6.6v13.2" />
        </>
      ) : name === 'search' ? (
        <>
          <Circle {...stroke} cx={11} cy={11} r={6.5} />
          <Path {...stroke} d="m20 20-4.2-4.2" />
        </>
      ) : name === 'profile' ? (
        <>
          <Circle {...stroke} cx={12} cy={8} r={3.6} />
          <Path {...stroke} d="M4.5 20c0-3.8 3.4-6 7.5-6s7.5 2.2 7.5 6z" />
        </>
      ) : name === 'edit' ? (
        <>
          <Path {...stroke} d="M4 20h4L19 9l-4-4L4 16z" />
          <Path {...stroke} d="m13.5 6.5 4 4" />
        </>
      ) : name === 'pin' ? (
        <Path {...stroke} d="M9 4h6l-.8 6 3.3 3.5v1.5h-11v-1.5L9.8 10zM12 15v5.5" />
      ) : name === 'back' ? (
        <Path {...stroke} d="m15 5-7 7 7 7" />
      ) : name === 'close' ? (
        <Path {...stroke} d="M6 6l12 12M18 6 6 18" />
      ) : name === 'plus' ? (
        <Path {...stroke} d="M12 5v14M5 12h14" />
      ) : name === 'target' ? (
        <>
          <Circle {...stroke} cx={12} cy={12} r={3} />
          <Circle {...stroke} cx={12} cy={12} r={8} />
        </>
      ) : name === 'play' ? (
        <Path d="M7 4.5v15l13-7.5z" fill={color} />
      ) : name === 'minus' ? (
        <Path {...stroke} d="M5 12h14" />
      ) : name === 'trash' ? (
        <Path {...stroke} d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5M14 11v5" />
      ) : name === 'grip' ? (
        <>
          {[8, 16].map((x) => [6, 12, 18].map((y) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} fill={color} />))}
        </>
      ) : name === 'check' ? (
        <Path {...stroke} d="m5 12 5 5 9-10" />
      ) : name === 'photos' ? (
        <>
          <Rect {...stroke} x={3} y={7} width={14} height={14} rx={2.5} />
          <Path {...stroke} d="M8 3h10.5A2.5 2.5 0 0 1 21 5.5V16" />
        </>
      ) : name === 'camera' ? (
        <>
          <Path
            {...stroke}
            d="M4 8.5A2.5 2.5 0 0 1 6.5 6H8l1.5-2h5L16 6h1.5A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"
          />
          <Circle {...stroke} cx={12} cy={12.5} r={3.2} />
        </>
      ) : name === 'chevronRight' ? (
        <Path {...stroke} d="m9 5 7 7-7 7" />
      ) : name === 'chevronDown' ? (
        <Path {...stroke} d="m6 9 6 6 6-6" />
      ) : name === 'up' ? (
        <Path {...stroke} d="m6 15 6-6 6 6" />
      ) : name === 'down' ? (
        <Path {...stroke} d="m6 9 6 6 6-6" />
      ) : name === 'clock' ? (
        <>
          <Circle {...stroke} cx={12} cy={12} r={8.5} />
          <Path {...stroke} d="M12 7.5V12l3 2" />
        </>
      ) : name === 'hourglass' ? (
        <Path {...stroke} d="M6 3h12M6 21h12M7.5 3v3.5c0 2.5 4.5 3.5 4.5 5.5s-4.5 3-4.5 5.5V21M16.5 3v3.5c0 2.5-4.5 3.5-4.5 5.5s4.5 3 4.5 5.5V21" />
      ) : name === 'catMakeup' ? (
        <Path {...stroke} d="M9 21h6V11H9zM10 11V6l4-3v8" />
      ) : name === 'catSkincare' ? (
        <Path {...stroke} d="M10 3h4v4h-4zM8 9h8v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1zM12 7v2" />
      ) : name === 'catHaircare' ? (
        <Path {...stroke} d="M5 4h14v4H5zM7 8v12M10 8v12M13 8v12M16 8v12" />
      ) : name === 'catBody' ? (
        <Path {...stroke} d="M10 3h4v3h-4zM9 6h6l1 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9z" />
      ) : name === 'catFragrance' ? (
        <>
          <Path {...stroke} d="M10 3h4v3h-4zM6 8h12v11a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" />
          <Circle {...stroke} cx={12} cy={14} r={2.5} />
        </>
      ) : name === 'catTools' ? (
        <Path {...stroke} d="M11 13h2v8h-2zM9 3h6l-1 10h-4z" />
      ) : name === 'catOther' ? (
        <>
          <Circle {...stroke} cx={6} cy={12} r={1.3} />
          <Circle {...stroke} cx={12} cy={12} r={1.3} />
          <Circle {...stroke} cx={18} cy={12} r={1.3} />
        </>
      ) : name === 'info' ? (
        <>
          <Circle {...stroke} cx={12} cy={12} r={8.5} />
          <Path {...stroke} d="M12 11v5.5M12 7.8v.01" />
        </>
      ) : name === 'settings' ? (
        <>
          <Circle {...stroke} cx={12} cy={12} r={3} />
          <Path
            {...stroke}
            d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"
          />
        </>
      ) : name === 'more' ? (
        <>
          <Circle cx={5} cy={12} r={2} fill={color} />
          <Circle cx={12} cy={12} r={2} fill={color} />
          <Circle cx={19} cy={12} r={2} fill={color} />
        </>
      ) : name === 'shelf' ? (
        <Path {...stroke} d="M4 15h16M7 15V8h4v7M13 15V5h4v10M3 19h18" />
      ) : name === 'star' ? (
        <Path
          stroke={color}
          strokeWidth={1.6}
          strokeLinejoin="round"
          fill={filled ? color : 'none'}
          d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"
        />
      ) : name === 'menu' ? (
        <Path {...stroke} d="M4 7h16M4 12h16M4 17h16" />
      ) : name === 'list' ? (
        <Path {...stroke} d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01" />
      ) : name === 'sort' ? (
        <Path {...stroke} d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" />
      ) : name === 'sliders' ? (
        <>
          <Path {...stroke} d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
          <Circle {...stroke} cx={15} cy={6} r={2} />
          <Circle {...stroke} cx={9} cy={12} r={2} />
          <Circle {...stroke} cx={17} cy={18} r={2} />
        </>
      ) : name === 'archive' ? (
        <Path {...stroke} d="M3 7h18v4H3zM5 11v9h14v-9M10 15h4" />
      ) : name === 'flag' ? (
        <Path {...stroke} d="M6 21V4M6 4.5h11.5l-2.5 4 2.5 4H6" />
      ) : name === 'arrowRight' ? (
        <Path {...stroke} d="M5 12h14M13 6l6 6-6 6" />
      ) : name === 'have' ? (
        // Have · Want · Empties (D58, canvas IconsMixTick): a tick, a cart with a heart, an empty jar.
        <>
          <Circle {...stroke} cx={12} cy={12} r={9} />
          <Path {...stroke} d="m8 12.4 2.8 2.8L16 9.8" />
        </>
      ) : name === 'drawer' ? (
        <Path {...stroke} d="M4 4.5h16v15H4zM4 12h16M10 8.3h4M10 15.8h4" />
      ) : name === 'never' ? (
        <>
          <Circle {...stroke} cx={12} cy={12} r={8.5} />
          <Path {...stroke} d="m6 6 12 12" />
        </>
      ) : name === 'want' ? (
        <>
          <Path {...stroke} d="M2.5 3.5h2.6l2.3 11.5h10.8l2.3-8.5H6.2" />
          <Circle {...stroke} cx={9} cy={19.5} r={1.5} />
          <Circle {...stroke} cx={17} cy={19.5} r={1.5} />
          <Path {...stroke} d="M13 13.4c-2-1.3-2.8-2.2-2.8-3.2a1.4 1.4 0 0 1 2.8-.5 1.4 1.4 0 0 1 2.8.5c0 1-.8 1.9-2.8 3.2z" />
        </>
      ) : name === 'empties' ? (
        <>
          <Rect {...stroke} x={9} y={2.9} width={13} height={3.5} rx={1} transform="rotate(18 15.5 4.65)" />
          <Path {...stroke} d="M6.5 9.4h11v10.5a2.5 2.5 0 0 1-2.5 2.5H9a2.5 2.5 0 0 1-2.5-2.5z" />
        </>
      ) : name === 'usedUp' ? (
        <Path {...stroke} d="M4 7h16M6 7l1 13h10l1-13M9 7V4h6v3" />
      ) : name === 'lock' ? (
        <>
          <Path {...stroke} d="M7 11h10a1.5 1.5 0 0 1 1.5 1.5v6A1.5 1.5 0 0 1 17 20H7a1.5 1.5 0 0 1-1.5-1.5v-6A1.5 1.5 0 0 1 7 11z" />
          <Path {...stroke} d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
        </>
      ) : name === 'link' ? (
        <>
          <Path {...stroke} d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
          <Path {...stroke} d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        </>
      ) : name === 'external' ? (
        <Path {...stroke} d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
      ) : name === 'repeat' ? (
        <Path {...stroke} d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4" />
      ) : name === 'jar' ? (
        <>
          <Path {...stroke} d="M5 9h14v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
          <Path {...stroke} d="M4 6.5 18.5 3l.6 2.4L4.6 9z" />
        </>
      ) : name === 'globe' ? (
        <>
          <Circle {...stroke} cx={12} cy={12} r={9} />
          <Path {...stroke} d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
        </>
      ) : null}
    </Svg>
  );
}

/** A small line icon for each product category, for the category chips (D51). */
export const CATEGORY_ICON: Record<'makeup' | 'skincare' | 'haircare' | 'body' | 'fragrance' | 'tools' | 'other', IconName> = {
  makeup: 'catMakeup',
  skincare: 'catSkincare',
  haircare: 'catHaircare',
  body: 'catBody',
  fragrance: 'catFragrance',
  tools: 'catTools',
  other: 'catOther',
};

/** The icon for each collection, wherever it's named: Have, Want, Empties (D58). */
export const STATUS_ICON: Record<'owned' | 'wishlist' | 'finished', IconName> = {
  owned: 'have',
  wishlist: 'want',
  finished: 'empties',
};
