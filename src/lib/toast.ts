import { useSyncExternalStore } from 'react';

/**
 * One message for the whole app (D115), shown at the bottom of whatever screen is open. Used
 * when a change ends on another screen than the one it was made on: "Removed Heartleaf Clear
 * Pad" after a product page closes itself. A new message replaces the one showing.
 */
export type ToastButton = { label: string; onPress: () => void };

export type Toast = { key: number; message: string; button?: ToastButton };

let current: Toast | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** With a button ("Try again", D124), it stays a little longer. */
export function showToast(message: string, button?: ToastButton) {
  current = { key: Date.now(), message, button };
  emit();
}

export function hideToast() {
  current = null;
  emit();
}

export const showingToast = () => current?.message ?? null;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useToast = () => useSyncExternalStore(subscribe, () => current, () => current);
