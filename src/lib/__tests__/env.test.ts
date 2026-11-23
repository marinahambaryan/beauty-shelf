import { readEnv, resolveLocalHost } from '../env';

describe('readEnv', () => {
  it('reports every missing key', () => {
    expect(readEnv({})).toEqual({ missing: ['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY'] });
    expect(readEnv({ EXPO_PUBLIC_SUPABASE_URL: ' ', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k' })).toEqual({
      missing: ['EXPO_PUBLIC_SUPABASE_URL'],
    });
  });
  it('returns trimmed values when complete', () => {
    expect(readEnv({ EXPO_PUBLIC_SUPABASE_URL: ' http://x ', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k' })).toEqual({
      supabaseUrl: 'http://x',
      supabaseAnonKey: 'k',
    });
  });
});

describe('resolveLocalHost', () => {
  it('swaps a localhost URL for the dev server host', () => {
    expect(resolveLocalHost('http://127.0.0.1:55321', '192.168.10.25:8081')).toBe('http://192.168.10.25:55321');
    expect(resolveLocalHost('http://localhost:55321/', '192.168.10.25:8081')).toBe('http://192.168.10.25:55321/');
  });
  it('leaves hosted URLs and missing hosts alone', () => {
    expect(resolveLocalHost('https://abc.supabase.co', '192.168.10.25:8081')).toBe('https://abc.supabase.co');
    expect(resolveLocalHost('http://127.0.0.1:55321', undefined)).toBe('http://127.0.0.1:55321');
  });
});
