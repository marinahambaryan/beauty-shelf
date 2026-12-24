import { toAppError } from '@/lib/errors';
import { displayNameSchema, signInSchema, signUpSchema } from '../validation';

describe('auth validation', () => {
  it('normalises email', () => {
    expect(signInSchema.parse({ email: '  Me@Example.COM ', password: 'x' }).email).toBe('me@example.com');
  });
  it('rejects bad email and short passwords; the name is optional and trimmed', () => {
    expect(signInSchema.safeParse({ email: 'nope', password: 'x' }).success).toBe(false);
    expect(signUpSchema.safeParse({ name: '', email: 'a@b.co', password: 'short' }).success).toBe(false);
    expect(signUpSchema.parse({ name: '  Marina ', email: 'a@b.co', password: 'longenough' }).name).toBe('Marina');
    expect(signUpSchema.safeParse({ name: '', email: 'a@b.co', password: 'longenough' }).success).toBe(true);
    expect(signUpSchema.safeParse({ name: 'x'.repeat(61), email: 'a@b.co', password: 'longenough' }).success).toBe(false);
  });
  it('counts a password in bytes, as the server does', () => {
    const ok = (password: string) => signUpSchema.safeParse({ name: '', email: 'a@b.co', password }).success;
    expect(ok('a'.repeat(72))).toBe(true);
    expect(ok('a'.repeat(73))).toBe(false);
    expect(ok('ա'.repeat(36))).toBe(true);
    expect(ok('ա'.repeat(37))).toBe(false);
  });
  it('turns a blank display name into null', () => {
    expect(displayNameSchema.parse('   ')).toBeNull();
    expect(displayNameSchema.parse(' Marina ')).toBe('Marina');
  });
});

describe('toAppError', () => {
  it('maps database tokens and network failures to honest messages', () => {
    expect(toAppError({ message: 'version_conflict', code: 'P0001' }).kind).toBe('conflict');
    expect(toAppError({ message: 'shelf_full', code: 'P0001' }).kind).toBe('shelf_full');
    expect(toAppError(new TypeError('Network request failed')).kind).toBe('network');
    expect(toAppError({ message: 'Invalid login credentials' }).kind).toBe('auth');
    expect(toAppError('boom').kind).toBe('unknown');
  });
});
