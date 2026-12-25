import { emailInToken, parseAuthLink } from '../auth-link';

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

describe('emailInToken', () => {
  const token = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
  it('finds the address, whatever the padding', () => {
    for (const email of ['a@b.co', 'ab@b.co', 'abc@b.co', 'abcd@b.co']) expect(emailInToken(token({ email }))).toBe(email);
  });
  it('gives nothing for a token without one, or that can’t be read', () => {
    expect(emailInToken(token({ sub: '1' }))).toBeNull();
    expect(emailInToken('nonsense')).toBeNull();
    expect(emailInToken('a.%%%.c')).toBeNull();
  });
});
