import { useCallback, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/** How much is drawn at first, and how much each time the end comes near. */
export const FIRST = 24;
export const STEP = 48;
/** How near the end, in screens. */
const AHEAD = 2;

type At = Pick<NativeScrollEvent, 'contentOffset' | 'contentSize' | 'layoutMeasurement'>;
/** Whether the end is near enough to draw more, for a page or a sideways strip. */
export const nearEnd = ({ contentOffset, contentSize, layoutMeasurement }: At, sideways = false): boolean =>
  sideways
    ? contentSize.width - contentOffset.x - layoutMeasurement.width < layoutMeasurement.width * AHEAD
    : contentSize.height - contentOffset.y - layoutMeasurement.height < layoutMeasurement.height * AHEAD;

/**
 * A long list, drawn a part at a time: the first screens at once, the rest as you scroll. With a
 * few hundred products, drawing them all made every tap on a tab wait. `list` names what's shown;
 * a new one starts from the top again.
 */
export function useMore(list: string, total: number, sideways = false) {
  const [drawn, setDrawn] = useState({ list, count: FIRST });
  if (drawn.list !== list) setDrawn({ list, count: FIRST });
  const count = drawn.list === list ? drawn.count : FIRST;
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (count < total && nearEnd(e.nativeEvent, sideways)) setDrawn((d) => (d.count === count ? { ...d, count: count + STEP } : d));
    },
    [count, total, sideways],
  );
  return { count, onScroll };
}
