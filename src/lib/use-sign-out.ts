import { useMutation, useQueryClient } from '@tanstack/react-query';

import { forgetSignedPhotos } from '@/data/photos';
import { forgetCache } from './query-persist';
import { requireSupabase } from './supabase';

/**
 * Log out on this device. Local scope always works, even offline or when the saved
 * session is stale, so the person is never stuck signed in. Cached data is dropped.
 */
export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const db = requireSupabase();
      const userId = (await db.auth.getSession()).data.session?.user.id;
      const { error } = await db.auth.signOut({ scope: 'local' });
      if (error) throw error;
      // The copy of this account kept for offline use goes too (D39).
      if (userId) await forgetCache(userId);
      forgetSignedPhotos();
    },
    onSuccess: () => queryClient.clear(),
  });
}
