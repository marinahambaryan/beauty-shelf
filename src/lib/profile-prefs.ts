import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { OwnershipStatus } from '@/domain/library';
import { PROFILE_SORTS, type ProfileSort } from '@/domain/profile';

const KEY = 'beauty-shelf/profile-prefs';

export type ProfileView = 'shelf' | 'list';
type Prefs = { view: ProfileView; sort: Record<OwnershipStatus, ProfileSort> };

const DEFAULTS: Prefs = { view: 'shelf', sort: { wishlist: 'added', owned: 'added', finished: 'added' } };

// How Profile is shown — shelf or list, and each tab's sort — remembered on this device.
let prefs: Prefs = DEFAULTS;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
/** What was saved, if that tab still offers it. */
const sortOr = (status: OwnershipStatus, v: unknown): ProfileSort => PROFILE_SORTS[status].find((s) => s === v) ?? 'added';

AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (!raw) return;
    const saved = JSON.parse(raw) as Partial<{ view: unknown; sort: Partial<Record<OwnershipStatus, unknown>> }>;
    prefs = {
      view: saved.view === 'list' ? 'list' : 'shelf',
      sort: {
        wishlist: sortOr('wishlist', saved.sort?.wishlist),
        owned: sortOr('owned', saved.sort?.owned),
        finished: sortOr('finished', saved.sort?.finished),
      },
    };
    emit();
  })
  .catch(() => {});

const write = (next: Prefs) => {
  prefs = next;
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
};

export const setProfileView = (view: ProfileView) => write({ ...prefs, view });
export const setProfileSort = (status: OwnershipStatus, sort: ProfileSort) =>
  write({ ...prefs, sort: { ...prefs.sort, [status]: sort } });

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useProfilePrefs() {
  return useSyncExternalStore(subscribe, () => prefs, () => prefs);
}
