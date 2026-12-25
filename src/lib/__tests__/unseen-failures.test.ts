import { MutationObserver, QueryClient } from '@tanstack/react-query';

import { showToast } from '../toast';
import { tellUnseenFailures } from '../unseen-failures';

jest.mock('../toast', () => ({ showToast: jest.fn() }));

const setUp = () => {
  const client = new QueryClient();
  client.setQueryData(['library'], [{ id: '1', name: 'Serum C' }]);
  tellUnseenFailures(client);
  const fails: ((e: unknown) => void)[] = [];
  const page = new MutationObserver<unknown, unknown, { id: string }>(client, {
    mutationFn: () => new Promise((_r, reject) => fails.push(reject)),
  });
  return { page, fails, leave: page.subscribe(() => undefined) };
};
const settle = () => new Promise((r) => setTimeout(r, 0));
beforeEach(() => jest.mocked(showToast).mockClear());

test('a save that fails after its page was left is named', async () => {
  const { page, fails, leave } = setUp();
  page.mutate({ id: '1' }).catch(() => undefined);
  await settle();
  leave();
  fails[0]!(new Error('boom'));
  await settle();
  expect(showToast).toHaveBeenCalledTimes(1);
  expect(showToast).toHaveBeenCalledWith(expect.stringMatching(/^Serum C: /));
});

test('a page still open says it itself, also for the save before its last one', async () => {
  const { page, fails } = setUp();
  page.mutate({ id: '1' }).catch(() => undefined);
  page.mutate({ id: '1' }).catch(() => undefined);
  await settle();
  fails.forEach((f) => f(new Error('boom')));
  await settle();
  expect(showToast).not.toHaveBeenCalled();
});
