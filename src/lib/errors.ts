/**
 * Turns Supabase / network failures into short, honest, user-facing messages.
 * The database raises stable tokens (e.g. 'version_conflict', 'shelf_full') that we map here.
 */
export type AppErrorKind =
  | 'network'
  | 'server'
  | 'conflict'
  | 'shelf_full'
  | 'auth'
  | 'not_found'
  | 'validation'
  | 'photo'
  | 'unknown';

export type AppError = { kind: AppErrorKind; message: string };

type Raw = { message?: unknown; code?: unknown; status?: unknown; name?: unknown; hint?: unknown };

export function toAppError(error: unknown): AppError {
  const e = (typeof error === 'object' && error !== null ? error : { message: String(error) }) as Raw;
  const message = typeof e.message === 'string' ? e.message : '';
  const code = typeof e.code === 'string' ? e.code : '';

  // The server answered, but is struggling: a 5xx, or a query it gave up on (57014, "statement
  // timeout"). Checked first, so it never reads as the phone being offline.
  if ((typeof e.status === 'number' && e.status >= 500) || code === '57014') {
    return { kind: 'server', message: 'Beauty Shelf isn’t answering right now. Try again in a minute.' };
  }
  // No answer in time: a save may still have gone through, so don't say it didn't.
  if (/timed? ?out/i.test(message)) {
    return { kind: 'network', message: 'The connection is too slow. Check whether this was saved before you try again.' };
  }
  if (
    /network request failed|failed to fetch|fetch failed|networkerror/i.test(message) ||
    e.name === 'AuthRetryableFetchError' ||
    e.name === 'FunctionsFetchError'
  ) {
    return { kind: 'network', message: 'You appear to be offline. Nothing was saved — try again when you’re connected.' };
  }
  if (message === 'version_conflict') {
    return { kind: 'conflict', message: 'This changed on another device. You’re seeing the latest now, so try again.' };
  }
  if (message === 'photo_too_large' || /payload too large|exceeded the maximum allowed size/i.test(message)) {
    return { kind: 'photo', message: 'That photo is over 5 MB. Choose a smaller one.' };
  }
  if (message === 'video_too_large') {
    return { kind: 'photo', message: 'That video is over 50 MB. Choose a shorter one.' };
  }
  if (/mime type .* is not supported|invalid_mime_type/i.test(message)) {
    return { kind: 'photo', message: 'That file type isn’t supported. Use a JPG, PNG, WebP or HEIC photo.' };
  }
  if (message === 'camera_permission') {
    return {
      kind: 'photo',
      message: 'Beauty Shelf can’t use the camera. Allow camera access in Settings, or choose a photo instead.',
    };
  }
  if (message === 'shelf_full') {
    return { kind: 'shelf_full', message: 'Your routine holds up to 18 products. Remove or replace one first.' };
  }
  if (message === 'rate_what_you_have') {
    return { kind: 'validation', message: 'You can rate it once it’s in Have or Empties.' };
  }
  if (message === 'display_name_required') {
    return { kind: 'validation', message: 'Add your name first. It shows with your review.' };
  }
  if (/product_reviews_one_per_person/.test(message)) {
    return { kind: 'conflict', message: 'You’ve already reviewed this product. Reload to edit your review.' };
  }
  if (message === 'too_many_pending') {
    return { kind: 'validation', message: 'You have 20 products waiting for review. Try again once some are reviewed.' };
  }
  // 40 new products in a day: somebody adding everything they own can get there.
  if (message === 'too_many_added') {
    return { kind: 'validation', message: 'You added a lot of new products today. This one stays in your products; add it to the catalogue tomorrow.' };
  }
  if (message === 'too_many_reports') {
    return { kind: 'validation', message: 'You’ve sent a lot of reports today. Try again tomorrow.' };
  }
  if (message === 'already_in_catalogue') {
    return { kind: 'validation', message: 'This product is already in the catalogue.' };
  }
  if (/invalid login credentials/i.test(message)) {
    return { kind: 'auth', message: 'That email and password don’t match an account.' };
  }
  if (/user already registered/i.test(message)) {
    return { kind: 'auth', message: 'An account with this email already exists. Try signing in.' };
  }
  if (/email not confirmed/i.test(message)) {
    return { kind: 'auth', message: 'Confirm your email first — check your inbox for the link.' };
  }
  if (code === 'weak_password') {
    return { kind: 'auth', message: 'That password is too easy to guess, or has been in a leak. Choose a different one.' };
  }
  if (code === 'same_password') {
    return { kind: 'auth', message: 'That’s already your password. Choose a different one.' };
  }
  if (code === 'user_banned' || /user is banned/i.test(message)) {
    return { kind: 'auth', message: 'This account is suspended.' };
  }
  if (e.status === 429) {
    return { kind: 'auth', message: 'Too many tries. Wait a minute, then try again.' };
  }
  // A saved sign-in whose account no longer exists (e.g. after a local database reset).
  if (code === '23503' && /_user_id_fkey/.test(message)) {
    return { kind: 'auth', message: 'Your sign-in is out of date. Sign out and sign in again.' };
  }
  if (message === 'review_gone') {
    return { kind: 'not_found', message: 'That review isn’t here any more.' };
  }
  if (message === 'journal_entry_gone') {
    return { kind: 'not_found', message: 'That isn’t in your Journal any more.' };
  }
  if (message === 'journal_pin_gone') {
    return { kind: 'not_found', message: 'That photo or product isn’t in this entry any more.' };
  }
  if (message === 'journal_entry_empty') {
    return { kind: 'validation', message: 'Keep a photo, a video or a product. To take out everything, delete it instead.' };
  }
  if (message === 'journal_too_many_photos') {
    return { kind: 'validation', message: 'Up to 10 photos and videos fit together. Take one off first.' };
  }
  if (message === 'journal_future_day') {
    return { kind: 'validation', message: 'That day is still to come. Choose today or an earlier day.' };
  }
  // The routine names the product differently when it's gone (42501, as for one that isn't yours).
  if (code === 'P0002' || code === 'PGRST116' || message === 'library item not found') {
    return { kind: 'not_found', message: 'We couldn’t find that product. It may have been deleted.' };
  }
  if (code === '23514' || code === '22023' || code === '23505') {
    return { kind: 'validation', message: 'That change isn’t allowed. Check the details and try again.' };
  }
  // In development, say what actually failed so it can be reported and fixed.
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const detail = [code, message].filter(Boolean).join(' ').slice(0, 300);
    console.warn('[toAppError]', error);
    if (detail) return { kind: 'unknown', message: `Something went wrong. Try again.\n\nDetails: ${detail}` };
  }
  return { kind: 'unknown', message: 'Something went wrong. Try again.' };
}

/** Refused because it changed, or was removed, on another device: only the newer version helps. */
export function changedElsewhere(error: unknown): boolean {
  const { kind } = toAppError(error);
  return kind === 'conflict' || kind === 'not_found';
}

/** For the signed-out screens, where there is nothing to save: the same messages, without "Nothing was saved". */
export function authMessage(error: unknown): string {
  const e = toAppError(error);
  return e.kind === 'network' ? 'You appear to be offline. Try again when you’re connected.' : e.message;
}

/** supabase-js couldn't refresh the sign-in for now (offline, or the server is down): it's still good. */
export const isPassingAuthError = (error: unknown) =>
  (error as Raw | null)?.name === 'AuthRetryableFetchError' || toAppError(error).kind === 'network';

export const isUnconfirmedEmail = (error: unknown) => /email not confirmed/i.test(String((error as Raw | null)?.message ?? ''));

/**
 * What to say when a Forgot password email didn't go, or null to answer "on its way". An
 * unknown address is never said. "…only request this after 40 seconds" comes back just for
 * addresses with an account, and a link went out moments ago, so it counts as sent (D35).
 */
export function resetLinkProblem(error: unknown): string | null {
  if (!error) return null;
  const { status, message } = error as Raw;
  if (status === 429) return /after \d+ seconds?/i.test(String(message)) ? null : authMessage(error);
  const { kind } = toAppError(error);
  return kind === 'network' || kind === 'server' ? authMessage(error) : null;
}
