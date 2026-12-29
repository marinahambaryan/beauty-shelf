import { useSyncExternalStore } from 'react';

import type { NewPhoto } from '@/data/journal';

/**
 * Photos picked for a new Journal entry, on their way to "What did you use?" (D130). They live
 * in memory only: too big for a link, and gone with the page.
 */
let photos: readonly NewPhoto[] = [];
const listeners = new Set<() => void>();

export function setDraftPhotos(next: readonly NewPhoto[]) {
  photos = next;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useDraftPhotos = () => useSyncExternalStore(subscribe, () => photos, () => photos);
