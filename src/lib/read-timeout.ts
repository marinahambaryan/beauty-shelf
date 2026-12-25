/**
 * Reads give up after a while, so a connection that hangs counts as offline (D39, D120): the app
 * says so, shows its saved copy, and carries on when the server answers. The phone itself waits
 * a minute or more. Saves keep that limit: one that seems to hang may still have gone through.
 */
export const READ_TIMEOUT_MS = 20_000;

/** Functions that only read, though they're called with POST. */
const READS = /\/rest\/v1\/rpc\/(search_catalog|count_catalog|product_rating_summary|product_reviews_page|top_rated_products)\b/;

export function isRead(url: string, method = 'GET'): boolean {
  // Photos may take longer on a slow connection.
  if (url.includes('/storage/v1/')) return false;
  return /^(get|head)$/i.test(method) ? url.includes('/rest/v1/') : READS.test(url);
}

type Fetch = typeof fetch;

export function withReadTimeout(send: Fetch, ms = READ_TIMEOUT_MS): Fetch {
  return (async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!isRead(url, init?.method)) return send(input, init);
    const abort = new AbortController();
    const cancel = () => abort.abort();
    if (init?.signal?.aborted) cancel();
    init?.signal?.addEventListener('abort', cancel);
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      cancel();
    }, ms);
    try {
      return await send(input, { ...init, signal: abort.signal });
    } catch (error) {
      if (!late) throw error;
      // Worded like the phone's own time-out, so toAppError reads it as the network. Named an
      // abort, because supabase-js tries anything else three more times, 20 seconds each.
      throw Object.assign(new Error('Network request timed out'), { name: 'AbortError' });
    } finally {
      clearTimeout(timer);
      init?.signal?.removeEventListener('abort', cancel);
    }
  }) as Fetch;
}
