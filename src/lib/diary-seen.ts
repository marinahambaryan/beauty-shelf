import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

const KEY = 'beauty-shelf/diary-seen';

// When you last opened the Diary, remembered on this device (D60). Profile's clock button shows
// a dot while something newer happened. Undefined until storage has been read.
let seen: string | null | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(KEY)
  .then((raw) => {
    seen = raw;
    emit();
  })
  .catch(() => {
    seen = null;
    emit();
  });

export function markDiarySeen(at: string) {
  if (seen && seen >= at) return;
  seen = at;
  emit();
  AsyncStorage.setItem(KEY, at).catch(() => {});
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The time you last opened the Diary; null if never, undefined while loading. */
export function useDiarySeen() {
  return useSyncExternalStore(subscribe, () => seen, () => seen);
}
