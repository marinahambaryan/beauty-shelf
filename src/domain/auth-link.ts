/**
 * What a link from one of our emails carries when it opens the app (Set a new password).
 * Supabase sends either tokens in the #fragment (implicit flow) or ?code= (PKCE), or an
 * error such as an expired link. Anything else is not for us.
 */
export type AuthLink =
  | { kind: 'tokens'; accessToken: string; refreshToken: string; type: string | null }
  | { kind: 'code'; code: string }
  | { kind: 'error'; reason: 'expired' | 'other'; description: string | null };

/** The address in a sign-in token, to fill in a form with. Never proof of who someone is. */
export function emailInToken(accessToken: string): string | null {
  try {
    const part = accessToken.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
    const email = (JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '='))) as { email?: unknown }).email;
    return typeof email === 'string' && email ? email : null;
  } catch {
    return null;
  }
}

export function parseAuthLink(url: string | null | undefined): AuthLink | null {
  if (!url) return null;
  const hashAt = url.indexOf('#');
  const queryAt = url.indexOf('?');
  const query = new URLSearchParams(queryAt >= 0 ? url.slice(queryAt + 1, hashAt > queryAt ? hashAt : undefined) : '');
  const hash = new URLSearchParams(hashAt >= 0 ? url.slice(hashAt + 1) : '');
  const get = (k: string) => hash.get(k) ?? query.get(k);

  const error = get('error') ?? get('error_code');
  if (error) {
    const code = get('error_code') ?? error;
    return {
      kind: 'error',
      reason: /expired|otp_expired|access_denied/i.test(code) ? 'expired' : 'other',
      description: get('error_description'),
    };
  }
  const accessToken = get('access_token');
  const refreshToken = get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'tokens', accessToken, refreshToken, type: get('type') };
  const code = query.get('code');
  if (code) return { kind: 'code', code };
  return null;
}
