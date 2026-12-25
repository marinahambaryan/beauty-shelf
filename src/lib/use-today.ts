import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { todayISO } from '@/domain/library';

/** Just after midnight, the next time the date changes. */
const untilTomorrow = (now = new Date()) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1).getTime() - now.getTime();

/** Calls `check` whenever the date may have changed. */
export function watchDay(check: () => void) {
  let midnight: ReturnType<typeof setTimeout>;
  const watch = () => {
    clearTimeout(midnight);
    midnight = setTimeout(again, untilTomorrow());
  };
  const again = () => {
    check();
    watch();
  };
  watch();
  const app = AppState.addEventListener('change', (state) => {
    if (state === 'active') again();
  });
  return () => {
    clearTimeout(midnight);
    app.remove();
  };
}
const snapshot = () => todayISO();

/**
 * Today's date, for screens that count days. The phone keeps the app asleep for days at a time,
 * so it's checked when you come back, and at midnight while the app is open.
 */
export const useToday = () => useSyncExternalStore(watchDay, snapshot, snapshot);
