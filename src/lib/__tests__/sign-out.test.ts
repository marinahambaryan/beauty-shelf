import { Image } from 'expo-image';

import { forgetSignedPhotos } from '@/data/photos';
import { endSession } from '../use-sign-out';

const mockStore = new Map<string, string>();
const mockSignOut = jest.fn();
const mockAsked: boolean[] = [];
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItem: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  removeItem: jest.fn(async (k: string) => void mockStore.delete(k)),
}));
jest.mock('expo-image', () => ({ Image: { clearMemoryCache: jest.fn(async () => true), clearDiskCache: jest.fn(async () => true) } }));
jest.mock('@/data/photos', () => ({ forgetSignedPhotos: jest.fn() }));
jest.mock('../auth', () => ({ useAuth: jest.fn(), signingOut: (yes: boolean) => mockAsked.push(yes) }));
jest.mock('../supabase', () => ({
  sessionStorageKey: 'session',
  storedSession: async () => JSON.parse(mockStore.get('session') ?? 'null'),
  requireSupabase: () => ({ auth: { signOut: mockSignOut } }),
}));

const COPY = 'beauty-shelf:cache:v1:u';
const signedIn = (secondsLeft: number) => {
  mockStore.set('session', JSON.stringify({ expires_at: Date.now() / 1000 + secondsLeft }));
  mockStore.set(COPY, 'library');
};
const offline = { name: 'AuthRetryableFetchError', message: 'Network request failed' };

beforeEach(() => {
  mockStore.clear();
  mockAsked.length = 0;
  jest.clearAllMocks();
});
afterEach(() => {
  // Asked for, so nothing says "You've been signed out", and the next one that isn't still will.
  expect(mockAsked).toEqual([true, false]);
  expect(mockStore.size).toBe(0);
  expect(forgetSignedPhotos).toHaveBeenCalled();
  expect(Image.clearDiskCache).toHaveBeenCalled();
});

describe('endSession', () => {
  test('offline, supabase-js drops the sign-in but reports an error: the rest still goes', async () => {
    signedIn(3600);
    mockSignOut.mockImplementation(async () => {
      mockStore.delete('session');
      return { error: offline };
    });
    await endSession('u');
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });
  test('an expired sign-in is dropped before supabase-js can try to refresh it', async () => {
    signedIn(-10);
    mockSignOut.mockImplementation(async () => {
      expect(mockStore.has('session')).toBe(false);
      return { error: null };
    });
    await endSession('u');
  });
  test('a sign-in that supabase-js left behind is dropped too', async () => {
    signedIn(3600);
    mockSignOut.mockRejectedValue(offline);
    await endSession('u');
    expect(mockSignOut).toHaveBeenCalledTimes(2);
  });
});
