import { didntLoad, markRemovedHere, offlineMessage, pageState, wasRemovedHere, type PageRead } from '../empty-page';
import { hideToast, showingToast, showToast } from '../toast';

const read = (over: Partial<PageRead> = {}): PageRead => ({
  data: [],
  error: null,
  isError: false,
  fetchStatus: 'idle',
  isFetchedAfterMount: true,
  refetch: () => undefined,
  ...over,
});
const failed = (error: unknown, over: Partial<PageRead> = {}) => read({ data: undefined, isError: true, error, ...over });

describe('pageState', () => {
  test('gone only once the server has answered', () => {
    expect(pageState([read()], false, true)).toBe('gone');
    expect(pageState([read({ data: undefined, fetchStatus: 'fetching' })], false, true)).toBe('loading');
  });
  test('a saved copy without it is checked first, and a refresh waited for', () => {
    expect(pageState([read({ isFetchedAfterMount: false })], false, true)).toBe('unsure');
    expect(pageState([read({ isFetchedAfterMount: false, fetchStatus: 'fetching' })], false, true)).toBe('loading');
    expect(pageState([read({ fetchStatus: 'fetching' })], false, true)).toBe('loading');
  });
  test('something to show stays, whatever a refresh does', () => {
    expect(pageState([read({ fetchStatus: 'fetching' })], true, true)).toBe('here');
    expect(pageState([read({ fetchStatus: 'paused' })], true, false)).toBe('here');
    expect(pageState([failed({ message: 'boom' }, { data: [] })], true, true)).toBe('here');
  });
  test('offline is not gone, even when the saved copy lacks it', () => {
    expect(pageState([read({ data: undefined, fetchStatus: 'paused' })], false, false)).toBe('offline');
    expect(pageState([read({ isFetchedAfterMount: false, fetchStatus: 'paused' })], false, false)).toBe('offline');
  });
  test('paused by the app being in the background waits', () => {
    expect(pageState([read({ data: undefined, fetchStatus: 'paused' })], false, true)).toBe('loading');
  });
  test('one read that failed is enough, but not a failure from before the page opened', () => {
    expect(pageState([read({ fetchStatus: 'fetching' }), failed({ message: 'boom' })], false, true)).toBe('failed');
    expect(pageState([failed({ message: 'boom' }, { isFetchedAfterMount: false })], false, true)).toBe('unsure');
  });
  test('a link with a cut-off id leads to nothing, and trying again would not help', () => {
    expect(pageState([failed({ code: '22P02', message: 'invalid input syntax for type uuid' })], false, true)).toBe('gone');
  });
  test('removed by you: nothing to tell, even while the list refreshes or fails', () => {
    expect(wasRemovedHere('p1')).toBe(false);
    markRemovedHere('p1');
    expect(wasRemovedHere('p1')).toBe(true);
    expect(wasRemovedHere(undefined)).toBe(false);
    expect(pageState([read({ fetchStatus: 'paused' })], false, false, true)).toBe('removed');
  });
});

describe('what it says', () => {
  beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  test('blames the connection only when it is the connection', () => {
    expect(offlineMessage('This product')).toBe('This product didn’t load. Check your connection.');
    expect(didntLoad('This product', new TypeError('Network request failed'))).toBe('This product didn’t load. Check your connection.');
    expect(didntLoad('Your diary', { code: '57014', message: 'canceling statement' })).toBe(
      'Your diary didn’t load. Beauty Shelf isn’t answering right now. Try again in a minute.',
    );
  });
  test('shows no codes or details', () => {
    expect(didntLoad('This product', { code: '42501', message: 'permission denied' })).toBe('This product didn’t load.');
  });
});

test('the message at the bottom knows what it is showing', () => {
  showToast('Gone', { label: 'Try again', onPress: () => {} });
  expect(showingToast()).toBe('Gone');
  hideToast();
  expect(showingToast()).toBeNull();
});
