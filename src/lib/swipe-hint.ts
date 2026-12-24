import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

const KEY = 'beauty-shelf/swipe-hint-seen';

/**
 * Whether Profile has shown that its rows swipe (D110). The first row peeks once on this
 * device, then never again. Until the saved answer is read it counts as seen, so the peek
 * never plays twice.
 */
let seen = true;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(KEY)
  .then((v) => {
    seen = v === '1';
    loaded = true;
    emit();
  })
  .catch(() => {
    loaded = true;
  });

export function markSwipeHintSeen() {
  if (seen && loaded) return;
  seen = true;
  emit();
  AsyncStorage.setItem(KEY, '1').catch(() => {});
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useSwipeHintSeen() {
  return useSyncExternalStore(subscribe, () => seen, () => seen);
}
