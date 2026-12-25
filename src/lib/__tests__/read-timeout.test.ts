import { toAppError } from '../errors';
import { isRead, withReadTimeout } from '../read-timeout';

const base = 'https://x.supabase.co';
/** Never answers, but stops when told to, like fetch. */
const hanging = ((_: unknown, init?: RequestInit) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
  })) as typeof fetch;

describe('withReadTimeout', () => {
  it('knows reads from saves', () => {
    expect(isRead(`${base}/rest/v1/library_items?select=*`)).toBe(true);
    expect(isRead(`${base}/rest/v1/rpc/search_catalog`, 'POST')).toBe(true);
    expect(isRead(`${base}/rest/v1/library_items`, 'PATCH')).toBe(false);
    expect(isRead(`${base}/rest/v1/rpc/add_variant_to_library`, 'POST')).toBe(false);
    expect(isRead(`${base}/storage/v1/object/photos/a.jpg`)).toBe(false);
  });

  it('counts a read that hangs as offline', async () => {
    const error = await withReadTimeout(hanging, 5)(`${base}/rest/v1/products`).catch((e) => e);
    expect(toAppError(error).kind).toBe('network');
    // supabase-js doesn't repeat aborted reads.
    expect(error.name).toBe('AbortError');
  });

  it('leaves a save waiting', async () => {
    const save = withReadTimeout(hanging, 5)(`${base}/rest/v1/library_items`, { method: 'POST' });
    const still = new Promise((r) => setTimeout(() => r('waiting'), 30));
    await expect(Promise.race([save, still])).resolves.toBe('waiting');
  });

  it('still stops when the caller stops', async () => {
    const stop = new AbortController();
    const read = withReadTimeout(hanging, 1000)(`${base}/rest/v1/products`, { signal: stop.signal });
    stop.abort();
    await expect(read).rejects.toThrow('Aborted');
  });
});
