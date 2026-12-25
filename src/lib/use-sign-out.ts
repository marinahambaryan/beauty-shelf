import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';

import { forgetSignedPhotos } from '@/data/photos';
import { signingOut, useAuth } from './auth';
import { forgetCache } from './query-persist';
import { finishRemoval } from './removing';
import { requireSupabase, sessionStorageKey, storedSession } from './supabase';

/** supabase-js refreshes a token this close to expiring before it does anything else. */
const REFRESH_MARGIN_MS = 90_000;
const REMOVAL_WAIT_MS = 3000;

/**
 * Ends the sign-in on this phone and drops what was kept for it: the offline copy (D39), the
 * links to own photos and the photos themselves. It never fails: a server that can't be reached
 * must not keep someone signed in, or leave their library behind.
 */
export async function endSession(userId: string | undefined) {
  const { auth } = requireSupabase();
  const drop = async () => {
    if (sessionStorageKey) await AsyncStorage.removeItem(sessionStorageKey).catch(() => undefined);
  };
  // A product just removed is deleted first, while still signed in; not for long, without a connection.
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([finishRemoval(), new Promise((done) => (timer = setTimeout(done, REMOVAL_WAIT_MS)))]);
  clearTimeout(timer);
  signingOut(true);
  // With an expired token supabase-js first asks for a new one, and offline it gives up there,
  // still signed in. Without a saved session it only signs out here.
  const saved = await storedSession();
  if (saved && (saved.expires_at ?? 0) * 1000 < Date.now() + REFRESH_MARGIN_MS) await drop();
  await auth.signOut({ scope: 'local' }).catch(() => undefined);
  if (await storedSession()) {
    await drop();
    await auth.signOut({ scope: 'local' }).catch(() => undefined);
  }
  signingOut(false);
  if (userId) await forgetCache(userId);
  forgetSignedPhotos();
  await Promise.all([Image.clearMemoryCache(), Image.clearDiskCache()]).catch(() => undefined);
}

/** Log out on this device. Cached data is dropped. */
export function useSignOut() {
  const queryClient = useQueryClient();
  const userId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: () => endSession(userId),
    onSuccess: () => queryClient.clear(),
  });
}
