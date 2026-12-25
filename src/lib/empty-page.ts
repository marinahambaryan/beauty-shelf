import { toAppError } from './errors';

/** What a page needs to know about each read it can't do without (a useQuery result fits). */
export type PageRead = {
  data: unknown;
  error: unknown;
  isError: boolean;
  fetchStatus: 'fetching' | 'paused' | 'idle';
  /** Answered, or failed, since the page opened: not only the saved copy. */
  isFetchedAfterMount: boolean;
  refetch: () => unknown;
};

/**
 * - `here`: there's something to show, whatever a refresh in the background does.
 * - `removed`: you removed it yourself on this phone, so there's nothing to tell.
 * - `offline` / `failed`: it couldn't be read, and nothing saved has it.
 * - `unsure`: only the saved copy says it isn't there: ask the server before saying so.
 * - `gone`: the server answered, and it isn't there.
 */
export type PageState = 'here' | 'removed' | 'offline' | 'failed' | 'loading' | 'unsure' | 'gone';

/** A link with a cut-off id: the database refuses it (22P02), so nothing can be there. */
const badId = (error: unknown) => (error as { code?: unknown } | null)?.code === '22P02';

export function pageState(reads: readonly PageRead[], found: boolean, online: boolean, removedHere = false): PageState {
  if (found) return 'here';
  if (removedHere) return 'removed';
  // Paused while online is only the app being in the background: it carries on by itself.
  if (!online && reads.some((r) => r.fetchStatus === 'paused')) return 'offline';
  const idle = reads.filter((r) => r.fetchStatus === 'idle');
  if (idle.some((r) => r.isFetchedAfterMount && r.isError && !badId(r.error))) return 'failed';
  if (idle.length < reads.length) return 'loading';
  if (reads.some((r) => !r.isFetchedAfterMount)) return 'unsure';
  return 'gone';
}

export const offlineMessage = (what: string) => `${what} didn’t load. Check your connection.`;

/** "This product didn't load.", and why when that's known. "Try again" is on the button beside it. */
export function didntLoad(what: string, error: unknown): string {
  const { kind, message } = toAppError(error);
  if (kind === 'network') return offlineMessage(what);
  // The other messages are about saving, or say no more than this one.
  return kind === 'server' ? `${what} didn’t load. ${message}` : `${what} didn’t load.`;
}

/** Products and collections removed on this phone since the app opened. Ids are never used twice. */
const removed = new Set<string>();
export const markRemovedHere = (id: string) => void removed.add(id);
/** Undone, or it didn't work. */
export const unmarkRemovedHere = (id: string) => void removed.delete(id);
export const wasRemovedHere = (id: string | undefined) => id !== undefined && removed.has(id);
