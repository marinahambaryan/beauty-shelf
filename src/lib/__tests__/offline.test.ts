import { onlineManager, QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

import { checkConnection, reportFailure, retryRead } from '../connectivity';
import { restoreCache, saveCache, shouldKeep } from '../query-persist';

const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  removeItem: jest.fn(async (k: string) => void mockStore.delete(k)),
}));
jest.mock('../env', () => ({ env: { supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: 'k' } }));

const ok = (queryKey: unknown[]) => ({ queryKey, state: { status: 'success' } }) as never;
const offlineError = new TypeError('Network request failed');

beforeEach(() => {
  jest.useFakeTimers();
  global.fetch = jest.fn(async () => new Response(null, { status: 200 })) as never;
});
afterEach(async () => {
  await jest.runOnlyPendingTimersAsync();
  mockStore.clear();
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

describe('shouldKeep', () => {
  test('keeps your own data and product pages', () => {
    expect(shouldKeep(ok(['library']))).toBe(true);
    expect(shouldKeep(ok(['library', 'events']))).toBe(true);
    expect(shouldKeep(ok(['profile']))).toBe(true);
    expect(shouldKeep(ok(['catalog', 'product', 'p1']))).toBe(true);
  });
  test('never keeps searches or failed reads', () => {
    expect(shouldKeep(ok(['catalog', 'search', 'toner', null]))).toBe(false);
    expect(shouldKeep({ queryKey: ['library'], state: { status: 'error' } } as never)).toBe(false);
  });
});

describe('saved copy', () => {
  test('comes back for the same account only', async () => {
    const a = new QueryClient();
    a.setQueryData(['library'], [{ id: '1', name: 'Serum C' }]);
    a.setQueryData(['catalog', 'search', 'x', null], ['secret']);
    await saveCache(a, 'user-a');

    const b = new QueryClient();
    await restoreCache(b, 'user-a');
    expect(b.getQueryData(['library'])).toEqual([{ id: '1', name: 'Serum C' }]);
    expect(b.getQueryData(['catalog', 'search', 'x', null])).toBeUndefined();

    const c = new QueryClient();
    await restoreCache(c, 'user-b');
    expect(c.getQueryData(['library'])).toBeUndefined();
  });
  test('expires after a week', async () => {
    const a = new QueryClient();
    a.setQueryData(['library'], []);
    await saveCache(a, 'u');
    const b = new QueryClient();
    await restoreCache(b, 'u', Date.now() + 8 * 24 * 60 * 60 * 1000);
    expect(b.getQueryData(['library'])).toBeUndefined();
    expect(mockStore.size).toBe(0);
  });
  test('a broken copy is ignored', async () => {
    mockStore.set('beauty-shelf:cache:v1:u', '{not json');
    const b = new QueryClient();
    await expect(restoreCache(b, 'u')).resolves.toBeUndefined();
  });
});

describe('going offline', () => {
  test('a network failure pauses reads instead of erroring, and marks the app offline', () => {
    expect(retryRead(5, offlineError)).toBe(true);
    expect(onlineManager.isOnline()).toBe(false);
  });
  test('other failures retry once, then show', () => {
    const denied = { message: 'permission denied', code: '42501' };
    expect(retryRead(0, denied)).toBe(true);
    expect(retryRead(1, denied)).toBe(false);
    expect(onlineManager.isOnline()).toBe(true);
  });
  test('comes back online when the server answers', async () => {
    reportFailure(offlineError);
    expect(onlineManager.isOnline()).toBe(false);
    await jest.advanceTimersByTimeAsync(8000);
    expect(onlineManager.isOnline()).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith('https://x.supabase.co/auth/v1/health', expect.anything());
  });
});

describe('checkConnection', () => {
  test('asks once for everyone waiting, and puts the app back online', async () => {
    reportFailure(offlineError);
    const answers = [checkConnection(), checkConnection()];
    expect(await Promise.all(answers)).toEqual([true, true]);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(onlineManager.isOnline()).toBe(true);
  });
  test('stays offline, and keeps asking, while the server is out of reach', async () => {
    reportFailure(offlineError);
    jest.mocked(global.fetch).mockRejectedValueOnce(offlineError);
    expect(await checkConnection()).toBe(false);
    expect(onlineManager.isOnline()).toBe(false);
    await jest.advanceTimersByTimeAsync(8000);
    expect(onlineManager.isOnline()).toBe(true);
  });
});

describe('coming back to the app while offline', () => {
  // Registered when the module loads, before any test runs.
  const listeners = (AppState.addEventListener as jest.Mock).mock.calls.map(([, tell]) => tell as (state: string) => void);

  test('asks at once, and still only one check goes on', async () => {
    global.fetch = jest.fn(async () => {
      throw offlineError;
    }) as never;
    reportFailure(offlineError);
    for (let i = 0; i < 3; i++) {
      listeners.forEach((tell) => tell('active'));
      await jest.advanceTimersByTimeAsync(1000);
    }
    expect(global.fetch).toHaveBeenCalledTimes(3);
    await jest.advanceTimersByTimeAsync(8000);
    expect(global.fetch).toHaveBeenCalledTimes(4);
    global.fetch = jest.fn(async () => new Response(null, { status: 200 })) as never;
  });
});

describe('a screen offline', () => {
  test('keeps showing the saved copy, then refreshes when the connection is back', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: retryRead } } });
    client.mount(); // as QueryClientProvider does: listens for coming back online
    client.setQueryData(['library'], ['saved'], { updatedAt: 0 });
    let connected = false;
    const read = jest.fn(async () => {
      if (!connected) throw offlineError;
      return ['fresh'];
    });

    void client.fetchQuery({ queryKey: ['library'], queryFn: read, staleTime: 0 });
    await jest.advanceTimersByTimeAsync(5000);
    const paused = client.getQueryState(['library']);
    expect(paused?.status).toBe('success');
    expect(paused?.fetchStatus).toBe('paused');
    expect(client.getQueryData(['library'])).toEqual(['saved']);

    connected = true;
    await jest.advanceTimersByTimeAsync(8000); // the server check answers
    await jest.advanceTimersByTimeAsync(1000);
    expect(client.getQueryData(['library'])).toEqual(['fresh']);
    client.unmount();
    client.clear();
  });
});
