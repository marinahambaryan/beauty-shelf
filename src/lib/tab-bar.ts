import { useEffect, useSyncExternalStore } from 'react';

/**
 * Lets a screen hide the floating tab bar for a moment, e.g. Home while the Have tray is
 * open (D41), so the tray can sit at the bottom edge where your thumb is.
 */
let hiders = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => hiders > 0;

export const useTabBarHidden = () => useSyncExternalStore(subscribe, snapshot, snapshot);

/** Hides the tab bar while `hide` is true and the calling screen is mounted. */
export function useHideTabBar(hide: boolean) {
  useEffect(() => {
    if (!hide) return;
    hiders += 1;
    emit();
    return () => {
      hiders -= 1;
      emit();
    };
  }, [hide]);
}
