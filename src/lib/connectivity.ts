import { focusManager, onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { env } from './env';
import { toAppError } from './errors';

/**
 * Knows whether Beauty Shelf can reach its server, without a native module (D39).
 *
 * A request that fails for network reasons marks the app offline. While offline, reads
 * pause and keep showing the saved copy, and a quiet check asks the server every few
 * seconds (and when the app comes back to the front); the first answer marks it online
 * again and paused reads resume. Writes are never queued: they fail and say nothing was saved.
 */
const PROBE_EVERY_MS = 8000;
const PROBE_TIMEOUT_MS = 5000;

let timer: ReturnType<typeof setTimeout> | null = null;
let probing = false;

async function serverAnswers(): Promise<boolean> {
  if ('missing' in env) return true;
  const abort = new AbortController();
  const stop = setTimeout(() => abort.abort(), PROBE_TIMEOUT_MS);
  try {
    // Any HTTP answer, even an error status, means the network and server are there.
    await fetch(`${env.supabaseUrl}/auth/v1/health`, { headers: { apikey: env.supabaseAnonKey }, signal: abort.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(stop);
  }
}

async function probe() {
  if (probing) return;
  probing = true;
  // Coming back to the app asks at once: the check already waiting mustn't go on as a second one.
  if (timer) clearTimeout(timer);
  timer = null;
  const up = await serverAnswers();
  probing = false;
  if (up) onlineManager.setOnline(true);
  else if (!onlineManager.isOnline() && !timer) timer = setTimeout(probe, PROBE_EVERY_MS);
}

export const isNetworkError = (error: unknown) => toAppError(error).kind === 'network';

/** Call with any failure; network failures switch the app to offline until the server answers. */
export function reportFailure(error: unknown) {
  if (!isNetworkError(error) || !onlineManager.isOnline()) return;
  onlineManager.setOnline(false);
  if (!timer) timer = setTimeout(probe, PROBE_EVERY_MS);
}

/**
 * Retry rule for reads: a network failure doesn't become an error screen. It switches to
 * offline, which pauses the read (keeping any saved data) until the connection is back.
 */
export function retryRead(failureCount: number, error: unknown) {
  if (isNetworkError(error)) {
    reportFailure(error);
    return true;
  }
  return failureCount < 1;
}

AppState.addEventListener('change', (state) => {
  if (state === 'active' && !onlineManager.isOnline()) void probe();
});

const subscribe = (onChange: () => void) => onlineManager.subscribe(onChange);
const snapshot = () => onlineManager.isOnline();

export const useOnline = () => useSyncExternalStore(subscribe, snapshot, snapshot);

// Coming back to the app counts as focus, so anything older than its stale time is fetched
// again: a photo an admin set, a product published while you were away (React Query only
// knows browser focus by itself).
focusManager.setEventListener((setFocused) => {
  const sub = AppState.addEventListener('change', (state) => setFocused(state === 'active'));
  return () => sub.remove();
});
