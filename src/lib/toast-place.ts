import { useFocusEffect } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';

/**
 * Where the message (D115) goes on the page that's open. It has a button in it for 8 seconds, so on
 * a page with its own buttons at the bottom it covered them, and a tap on "Used up" was a tap on
 * Undo. Such a page says where it's clear; the others keep it above the tab bar.
 */
export type ToastPlace = { top: number } | { bottom: number };

let place: ToastPlace | null = null;
const listeners = new Set<() => void>();
const set = (next: ToastPlace | null) => {
  place = next;
  listeners.forEach((l) => l());
};

/** While this page is the one open. `from` is the edge, `by` how far from it. */
export function useToastPlace(from: 'top' | 'bottom', by: number) {
  useFocusEffect(
    useCallback(() => {
      const mine: ToastPlace = from === 'top' ? { top: by } : { bottom: by };
      set(mine);
      // The next page may have said its own already.
      return () => {
        if (place === mine) set(null);
      };
    }, [from, by]),
  );
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useToastPlaceNow = () => useSyncExternalStore(subscribe, () => place, () => place);
