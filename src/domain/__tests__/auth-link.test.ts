import { parseAuthLink } from '../auth-link';

describe('parseAuthLink', () => {
  it('reads tokens from the fragment', () => {
    expect(parseAuthLink('beautyshelf://reset-password#access_token=a.b.c&refresh_token=r1&type=recovery&expires_in=3600')).toEqual({
      kind: 'tokens',
      accessToken: 'a.b.c',
      refreshToken: 'r1',
      type: 'recovery',
    });
  });
  it('reads a PKCE code from the query', () => {
    expect(parseAuthLink('beautyshelf://reset-password?code=abc123')).toEqual({ kind: 'code', code: 'abc123' });
  });
  it('recognises an expired link', () => {
    expect(
      parseAuthLink('beautyshelf://reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'),
    ).toEqual({ kind: 'error', reason: 'expired', description: 'Email link is invalid or has expired' });
  });
  it('ignores links without auth data', () => {
    expect(parseAuthLink('beautyshelf://reset-password')).toBeNull();
    expect(parseAuthLink(null)).toBeNull();
  });
});
