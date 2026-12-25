import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { isPassingAuthError } from './errors';
import { forgetCache } from './query-persist';
import { storedSession, supabase } from './supabase';
import { showToast } from './toast';

type AuthState = { session: Session | null; ready: boolean };

const AuthContext = createContext<AuthState>({ session: null, ready: false });

/** Restores the persisted session on launch and tracks sign-in / sign-out / refresh. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, ready: !supabase });

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const client = supabase;
    client.auth
      .getSession()
      .then(async ({ data, error }) => {
        // Offline (or with the server down) and an expired token, supabase-js can't refresh it and returns no session,
        // though the sign-in is still saved. Keep using it so the app opens on the saved copy;
        // it refreshes as soon as the server answers (D39).
        const session = data.session ?? (error && isPassingAuthError(error) ? await storedSession() : null);
        lastUserId = session?.user.id ?? null;
        if (active) setState({ session, ready: true });
        if (data.session) void dropIfAccountGone(client);
      })
      .catch(() => active && setState({ session: null, ready: true }));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // The first event repeats what getSession found; that handles the offline case above.
      if (event === 'INITIAL_SESSION') return;
      if (session) lastUserId = session.user.id;
      if (event === 'SIGNED_OUT') endedElsewhere();
      if (active) setState({ session, ready: true });
    });
    // Back in the app: the account may have been deleted, or signed out everywhere, meanwhile.
    // Without this every list came back empty, as if your products were gone.
    const app = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      void client.auth.getSession().then(({ data: now }) => (now.session ? dropIfAccountGone(client) : undefined), () => undefined);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
      app.remove();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

/** Who is signed in on this phone, for when that ends. */
let lastUserId: string | null = null;
let asked = false;
/** Sign out and Delete account say so first: anything else that ends the sign-in explains itself. */
export const signingOut = (yes: boolean) => {
  asked = yes;
};
/** The account was deleted, or its sign-ins ended, on another device. */
function endedElsewhere() {
  const userId = lastUserId;
  lastUserId = null;
  if (asked || !userId) return;
  // The saved copy goes too, as with Sign out.
  void forgetCache(userId);
  showToast('You’ve been signed out on this phone. Sign in to carry on.');
}

/**
 * A saved sign-in can outlive its account (deleted elsewhere, or a reset local database).
 * Ask the server, at launch and on coming back; if it says the user doesn't exist, sign out on this device so the
 * person signs in again instead of every save failing. Offline or other errors: keep it.
 */
async function dropIfAccountGone(client: NonNullable<typeof supabase>) {
  const { error } = await client.auth.getUser();
  if (!error) return;
  const status = 'status' in error ? (error.status as number | undefined) : undefined;
  const code = 'code' in error ? (error.code as string | undefined) : undefined;
  if (code !== 'user_not_found' && (status === 401 || status === 403)) {
    // Maybe only expired, on a phone whose clock is slow: renewing settles it. If the sign-in was
    // ended, that fails too, and supabase-js signs out by itself.
    const { error: refused } = await client.auth.refreshSession();
    if (!refused || isPassingAuthError(refused)) return;
  }
  if (code === 'user_not_found' || status === 401 || status === 403) {
    await client.auth.signOut({ scope: 'local' }).catch(() => {});
  }
}

export const useAuth = () => useContext(AuthContext);

/** For screens inside the signed-in group, where a session is guaranteed by the router guard. */
export function useUserId(): string {
  const { session } = useAuth();
  if (!session) throw new Error('useUserId used outside the signed-in area');
  return session.user.id;
}
