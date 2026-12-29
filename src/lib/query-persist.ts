import AsyncStorage from '@react-native-async-storage/async-storage';
import { dehydrate, hydrate, useQueryClient, type Query, type QueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Keeps a copy of what you last saw on this phone, per account, so the app opens with your
 * library and shelf even without a connection (D39). Only successful reads of your own data
 * and product pages are kept, never search results; the copy is replaced as reads succeed,
 * expires after a week, and is removed when you log out or delete your account.
 */
const VERSION = 1;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const SAVE_AFTER_MS = 1000;

const keyFor = (userId: string) => `beauty-shelf:cache:v${VERSION}:${userId}`;

export function shouldKeep(query: Pick<Query, 'queryKey' | 'state'>): boolean {
  if (query.state.status !== 'success') return false;
  const [root, kind] = query.queryKey as readonly unknown[];
  if (root === 'catalog') return kind === 'product';
  return root === 'library' || root === 'collections' || root === 'profile' || root === 'submission' || root === 'reviews' || root === 'journal';
}

type Saved = { version: number; savedAt: number; state: ReturnType<typeof dehydrate> };

export async function restoreCache(client: QueryClient, userId: string, now = Date.now()) {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    if (!raw) return;
    const saved = JSON.parse(raw) as Saved;
    if (saved.version !== VERSION || now - saved.savedAt > MAX_AGE_MS) {
      await AsyncStorage.removeItem(keyFor(userId));
      return;
    }
    hydrate(client, saved.state);
  } catch {
    // A broken copy only costs a normal load.
  }
}

export function saveCache(client: QueryClient, userId: string) {
  const saved: Saved = { version: VERSION, savedAt: Date.now(), state: dehydrate(client, { shouldDehydrateQuery: shouldKeep }) };
  return AsyncStorage.setItem(keyFor(userId), JSON.stringify(saved)).catch(() => undefined);
}

/** Saves a second after reads succeed or are removed, and when the app goes to the background. */
function keepSaving(client: QueryClient, userId: string) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void saveCache(client, userId);
    }, SAVE_AFTER_MS);
  };
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type === 'removed' || (event.type === 'updated' && event.action.type === 'success')) schedule();
  });
  const appState = AppState.addEventListener('change', (state) => {
    if (state !== 'active') void saveCache(client, userId);
  });
  return () => {
    unsubscribe();
    appState.remove();
    if (timer) clearTimeout(timer);
  };
}

export const forgetCache = (userId: string) => AsyncStorage.removeItem(keyFor(userId)).catch(() => undefined);

/**
 * Loads the signed-in person's saved copy before their screens mount, then keeps it current.
 * Switching accounts clears what the previous one left in memory. True once ready.
 */
export function useAccountCache(userId: string | null): boolean {
  const client = useQueryClient();
  const [readyFor, setReadyFor] = useState<string | null>(null);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    let stop = () => {};
    client.clear();
    void restoreCache(client, userId).then(() => {
      if (!active) return;
      stop = keepSaving(client, userId);
      setReadyFor(userId);
    });
    return () => {
      active = false;
      stop();
      // Signing back in to the same account loads afresh too, before its screens show.
      setReadyFor(null);
    };
  }, [client, userId]);
  return userId === null || readyFor === userId;
}
