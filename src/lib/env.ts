import Constants from 'expo-constants';

/**
 * Public client configuration. Expo inlines EXPO_PUBLIC_* at build time, so these must be
 * referenced statically (no dynamic process.env[key] lookups).
 */
export type Env = { supabaseUrl: string; supabaseAnonKey: string };

export function readEnv(source: Record<string, string | undefined>): Env | { missing: string[] } {
  const supabaseUrl = source.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = source.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const missing = [
    !supabaseUrl && 'EXPO_PUBLIC_SUPABASE_URL',
    !supabaseAnonKey && 'EXPO_PUBLIC_SUPABASE_ANON_KEY',
  ].filter((x): x is string => Boolean(x));
  if (missing.length || !supabaseUrl || !supabaseAnonKey) return { missing };
  return { supabaseUrl, supabaseAnonKey };
}

/**
 * A localhost Supabase URL only works where the backend runs. In development, point it at the
 * machine serving the JS bundle instead (hostUri, e.g. "192.168.1.5:8081"), so the same
 * .env.local works on a simulator and a phone on the same Wi-Fi, even after the Mac's IP changes.
 */
export function resolveLocalHost(supabaseUrl: string, hostUri: string | undefined): string {
  const devHost = hostUri?.split(':')[0];
  if (!devHost) return supabaseUrl;
  return supabaseUrl.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)(?=[:/]|$)/, `$1${devHost}`);
}

const parsed = readEnv({
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
});

export const env: Env | { missing: string[] } =
  __DEV__ && !('missing' in parsed)
    ? { ...parsed, supabaseUrl: resolveLocalHost(parsed.supabaseUrl, Constants.expoConfig?.hostUri) }
    : parsed;
