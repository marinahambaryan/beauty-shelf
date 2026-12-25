import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from '@/data/database.types';
import { env } from './env';
import { withReadTimeout } from './read-timeout';

export type Supabase = SupabaseClient<Database>;

/** null when the app is not configured — the root layout shows a setup screen instead of crashing. */
export const supabase: Supabase | null =
  'missing' in env
    ? null
    : createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
        auth: {
          storage: AsyncStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
        global: { fetch: withReadTimeout((input, init) => fetch(input, init)) },
      });

/** Where supabase-js keeps the session (its default name), read directly when offline (D39). */
export const sessionStorageKey =
  'missing' in env ? null : `sb-${new URL(env.supabaseUrl).hostname.split('.')[0]}-auth-token`;

/** The saved sign-in exactly as stored, without asking the server. Null if none or unreadable. */
export async function storedSession(): Promise<Session | null> {
  if (!sessionStorageKey) return null;
  try {
    const raw = await AsyncStorage.getItem(sessionStorageKey);
    const parsed = raw ? (JSON.parse(raw) as Session) : null;
    return parsed?.user?.id && parsed.refresh_token ? parsed : null;
  } catch {
    return null;
  }
}

export function requireSupabase(): Supabase {
  if (!supabase) throw new Error('Supabase is not configured. Copy .env.example to .env.local.');
  return supabase;
}

// Refresh tokens only while the app is foregrounded (recommended for React Native).
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
