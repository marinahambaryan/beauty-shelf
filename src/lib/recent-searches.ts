import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAuth } from './auth';

/** Kept per account, like the offline copy (D39), so a new sign-in on the same phone starts empty. */
const keyFor = (userId: string) => `beauty-shelf/recent-searches/${userId}`;
const MAX = 8;

/** Drops an account's recent searches, when the account is deleted. */
export const forgetRecentSearches = (userId: string) => AsyncStorage.removeItem(keyFor(userId)).catch(() => undefined);

/** Adds a search to the front of the list, without duplicates (ignoring case), keeping the newest few. */
export function pushRecent(list: readonly string[], query: string, max = MAX): string[] {
  const q = query.trim();
  if (!q) return [...list];
  return [q, ...list.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, max);
}

/** Recent searches, kept on this device only. Storage failures just mean an empty list. */
export function useRecentSearches() {
  const userId = useAuth().session?.user.id;
  // Tagged with the account it was read for, so another account never sees it, even for a render.
  const [stored, setStored] = useState<{ userId: string; list: string[] } | null>(null);
  const recent = useMemo(() => (stored && stored.userId === userId ? stored.list : []), [stored, userId]);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    AsyncStorage.getItem(keyFor(userId))
      .then((raw) => {
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        if (alive && Array.isArray(parsed)) setStored({ userId, list: parsed.filter((x): x is string => typeof x === 'string').slice(0, MAX) });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [userId]);

  const write = useCallback(
    (next: string[]) => {
      if (!userId) return;
      setStored({ userId, list: next });
      AsyncStorage.setItem(keyFor(userId), JSON.stringify(next)).catch(() => {});
    },
    [userId],
  );

  return {
    recent,
    remember: (query: string) => write(pushRecent(recent, query)),
    forget: (query: string) => write(recent.filter((x) => x !== query)),
    clear: () => write([]),
  };
}
