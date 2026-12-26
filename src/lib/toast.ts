import { useSyncExternalStore } from 'react';

/**
 * One message for the whole app (D115), shown at the bottom of whatever screen is open. Used
 * when a change ends on another screen than the one it was made on: "Removed Heartleaf Clear
 * Pad" after a product page closes itself. A new message replaces the one showing.
 */
export type ToastButton = { label: string; onPress: () => void };

export type Toast = {
  key: number;
  message: string;
  button?: ToastButton;
  /** A second thing to do about it, under the message: "It’s a spare" (D127). */
  more?: ToastButton;
  /** It went without its button being tapped: its time was up, or another message took its place. */
  onGone?: () => void;
};

let current: Toast | null = null;
let lastKey = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** With a button ("Try again", D124), it stays a little longer. */
export function showToast(message: string, button?: ToastButton, onGone?: () => void, more?: ToastButton): number {
  const before = current;
  current = { key: ++lastKey, message, button, more, onGone };
  emit();
  before?.onGone?.();
  return lastKey;
}

/** Hides the message showing; with a key, only if it's that one. */
export function hideToast(key?: number) {
  if (!current || (key !== undefined && current.key !== key)) return;
  const before = current;
  current = null;
  emit();
  before.onGone?.();
}

/** Its button was tapped: hides it without `onGone`, then does what the button says. */
export function pressToast(which: 'button' | 'more' = 'button') {
  const before = current;
  current = null;
  emit();
  before?.[which]?.onPress();
}

export const showingToast = () => current?.message ?? null;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useToast = () => useSyncExternalStore(subscribe, () => current, () => current);
