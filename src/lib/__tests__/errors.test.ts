import { authMessage, isPassingAuthError, resetLinkProblem, toAppError } from '../errors';

describe('toAppError', () => {
  test('a sign-in whose account is gone asks to sign in again', () => {
    const e = toAppError({
      code: '23503',
      message: 'insert or update on table "library_items" violates foreign key constraint "library_items_user_id_fkey"',
    });
    expect(e.kind).toBe('auth');
    expect(e.message).toMatch(/sign in again/);
  });
  test('catalogue refusals are explained', () => {
    expect(toAppError({ message: 'too_many_pending' }).message).toMatch(/20 products/);
    expect(toAppError({ message: 'too_many_added', code: 'P0001' }).message).toMatch(/tomorrow/);
    expect(toAppError({ message: 'too_many_reports', code: 'P0001' }).message).toMatch(/reports today.*tomorrow/);
    expect(toAppError({ message: 'already_in_catalogue' }).message).toMatch(/already in the catalogue/);
  });
  test('stale saves and full shelves keep their own messages', () => {
    expect(toAppError({ message: 'version_conflict' }).kind).toBe('conflict');
    expect(toAppError({ message: 'shelf_full' }).kind).toBe('shelf_full');
  });
  test('a product removed on another device is said to be gone, not "Something went wrong"', () => {
    expect(toAppError({ code: '42501', message: 'library item not found' }).kind).toBe('not_found');
    expect(toAppError({ code: 'P0002', message: 'not found' }).kind).toBe('not_found');
  });
  test('review refusals say what to do', () => {
    expect(toAppError({ message: 'display_name_required' }).message).toMatch(/Add your name/);
  expect(toAppError({ message: 'rate_what_you_have' }).message).toMatch(/Have or Empties/);
    const twice = toAppError({
      code: '23505',
      message: 'duplicate key value violates unique constraint "product_reviews_one_per_person"',
    });
    expect(twice.kind).toBe('conflict');
    expect(twice.message).toMatch(/already reviewed/);
  });
});

describe('offline or the server', () => {
  test('a struggling server is not the phone being offline', () => {
    expect(toAppError({ code: '57014', message: 'canceling statement due to statement timeout' }).kind).toBe('server');
    expect(toAppError({ name: 'AuthRetryableFetchError', status: 503, message: 'Service Unavailable' }).kind).toBe('server');
    expect(toAppError({ name: 'AuthRetryableFetchError', status: 0, message: 'Network request failed' }).kind).toBe('network');
  });
  test('an edge function that could not be reached is', () => {
    expect(toAppError({ name: 'FunctionsFetchError', message: 'Failed to send a request to the Edge Function' }).kind).toBe('network');
  });
  test('either way the saved sign-in is kept; a refused one is not', () => {
    expect(isPassingAuthError({ name: 'AuthRetryableFetchError', status: 503, message: '' })).toBe(true);
    expect(isPassingAuthError({ name: 'AuthRetryableFetchError', status: 0, message: '' })).toBe(true);
    expect(isPassingAuthError({ name: 'AuthApiError', status: 400, message: 'Invalid Refresh Token' })).toBe(false);
  });
});

describe('signed-out screens', () => {
  test('say what is wrong with a password or an account', () => {
    expect(authMessage({ code: 'weak_password', status: 422, message: 'weak' })).toMatch(/easy to guess/);
    expect(authMessage({ code: 'same_password', status: 422, message: 'same' })).toMatch(/already your password/);
    expect(authMessage({ code: 'user_banned', status: 400, message: 'User is banned' })).toMatch(/suspended/);
  });
  test('never talk about saving', () => {
    expect(authMessage(new TypeError('Network request failed'))).not.toMatch(/saved/);
  });
  test('Forgot password never says whether an address has an account', () => {
    expect(resetLinkProblem(null)).toBeNull();
    expect(resetLinkProblem({ status: 400, code: 'user_not_found', message: 'User not found' })).toBeNull();
    expect(resetLinkProblem({ status: 429, message: 'For security purposes, you can only request this after 40 seconds.' })).toBeNull();
  });
  test('Forgot password says when nothing was sent', () => {
    expect(resetLinkProblem({ status: 429, message: 'Request rate limit reached' })).toMatch(/Wait a minute/);
    expect(resetLinkProblem({ name: 'AuthRetryableFetchError', status: 500, message: 'Error sending recovery email' })).toMatch(/isn’t answering/);
    expect(resetLinkProblem(new Error('The request timed out.'))).toMatch(/offline/);
  });
});
