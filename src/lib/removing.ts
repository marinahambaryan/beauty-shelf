import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { reportFailure } from './connectivity';
import { markRemovedHere, unmarkRemovedHere } from './empty-page';
import { toAppError } from './errors';
import { hideToast, showToast } from './toast';

/**
 * Undo for "Remove from my products" (D125). Removing deletes the product with its notes, dates,
 * place in the routine and Diary lines, and nothing could bring those back. So it's only hidden
 * at first, and really deleted when the message with Undo goes: after 8 seconds, when another
 * message takes its place, when the app goes to the background, or before a change that would run
 * into it (`finishRemoval`). If the app is closed before that, the product is simply still there.
 */
export type Removal = {
  id: string;
  name: string;
  /** Really deletes it. */
  run: () => Promise<unknown>;
};

let waiting: { removal: Removal; toast: number } | null = null;
let running: Promise<unknown> = Promise.resolve();

/** Hidden everywhere. Once deleted it stays in here: a list asked for just before may still have it. */
let hidden: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const setHidden = (next: ReadonlySet<string>) => {
  hidden = next;
  listeners.forEach((l) => l());
};
const hide = (id: string) => {
  markRemovedHere(id);
  setHidden(new Set(hidden).add(id));
};
const show = (id: string) => {
  unmarkRemovedHere(id);
  setHidden(new Set([...hidden].filter((x) => x !== id)));
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useHiddenProducts = () => useSyncExternalStore(subscribe, () => hidden, () => hidden);

function finish(removal: Removal): Promise<unknown> {
  if (waiting?.removal !== removal) return running;
  const { toast } = waiting;
  waiting = null;
  // Its Undo would do nothing from now on.
  hideToast(toast);
  const done = removal.run().catch((e: unknown) => {
    reportFailure(e);
    show(removal.id);
    showToast(`${removal.name}: ${toAppError(e).message}`);
  });
  running = Promise.all([running, done]);
  return running;
}

/** Hides it now, says so with Undo, and deletes it when that message goes. */
export function removeWithUndo(removal: Removal) {
  if (waiting) void finish(waiting.removal);
  hide(removal.id);
  const undo = () => {
    if (waiting?.removal !== removal) return;
    waiting = null;
    show(removal.id);
    showToast(`${removal.name} is back`);
  };
  const toast = showToast(`Removed ${removal.name}`, { label: 'Undo', onPress: undo }, () => void finish(removal));
  waiting = { removal, toast };
}

/**
 * Deletes what's still waiting, and waits for it. Call it before adding a product (the same one
 * would be found as already there) or saving a routine (it still holds its place). Never fails:
 * a removal that didn't work says so itself.
 */
export const finishRemoval = (): Promise<unknown> => (waiting ? finish(waiting.removal) : running);

AppState.addEventListener('change', (state) => {
  if (state === 'background') void finishRemoval();
});
