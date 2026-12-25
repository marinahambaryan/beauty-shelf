import { AppState } from 'react-native';

import { collectionsWithout, withoutProducts } from '@/data/hidden';
import type { CollectionSummary } from '@/data/collections';
import { wasRemovedHere } from '../empty-page';
import { finishRemoval, removeWithUndo } from '../removing';
import { hideToast, pressToast, showingToast, showToast } from '../toast';

jest.mock('react-native', () => {
  const listeners: ((s: string) => void)[] = [];
  return { AppState: { addEventListener: (_: string, l: (s: string) => void) => listeners.push(l), say: (s: string) => listeners.forEach((l) => l(s)) } };
});
jest.mock('../connectivity', () => ({ reportFailure: jest.fn() }));

const remove = (id: string, run = jest.fn(async () => undefined)) => {
  removeWithUndo({ id, name: `Serum ${id}`, run });
  return run;
};
afterEach(async () => {
  hideToast();
  await finishRemoval();
  hideToast();
});

test('it is gone at once, and deleted only when the message goes', async () => {
  const run = remove('a');
  expect(showingToast()).toBe('Removed Serum a');
  expect(wasRemovedHere('a')).toBe(true);
  expect(run).not.toHaveBeenCalled();
  hideToast();
  await finishRemoval();
  expect(run).toHaveBeenCalledTimes(1);
  expect(wasRemovedHere('a')).toBe(true);
});

test('Undo brings it back and deletes nothing', async () => {
  const run = remove('b');
  pressToast();
  expect(showingToast()).toBe('Serum b is back');
  expect(wasRemovedHere('b')).toBe(false);
  hideToast();
  await finishRemoval();
  expect(run).not.toHaveBeenCalled();
});

test('removing another one deletes the first, and Undo is for the second', async () => {
  const first = remove('c');
  const second = remove('d');
  expect(first).toHaveBeenCalledTimes(1);
  expect(showingToast()).toBe('Removed Serum d');
  pressToast();
  await finishRemoval();
  expect(second).not.toHaveBeenCalled();
  expect(first).toHaveBeenCalledTimes(1);
});

test('another message, or leaving the app, deletes it', async () => {
  const one = remove('e');
  showToast('Changes saved');
  expect(one).toHaveBeenCalledTimes(1);
  expect(showingToast()).toBe('Changes saved');
  const two = remove('f');
  (AppState as unknown as { say: (s: string) => void }).say('background');
  expect(two).toHaveBeenCalledTimes(1);
  expect(showingToast()).toBeNull();
});

test('finishRemoval waits for the deletion', async () => {
  let deleted = false;
  remove('g', jest.fn(async () => {
    await new Promise((r) => setTimeout(r, 5));
    deleted = true;
    return undefined;
  }));
  await finishRemoval();
  expect(deleted).toBe(true);
});

test('when it does not work, it is back and says why', async () => {
  remove('h', jest.fn(async () => {
    throw new Error('Network request failed');
  }));
  await finishRemoval();
  expect(showingToast()).toMatch(/^Serum h: You appear to be offline/);
  expect(wasRemovedHere('h')).toBe(false);
});

test('a hidden product is out of the lists and the routine; nothing hidden changes nothing', () => {
  const all = [{ id: 'a' }, { id: 'b' }];
  expect(withoutProducts(all, (e) => e.id, new Set(['a']))).toEqual([{ id: 'b' }]);
  expect(withoutProducts(all, (e) => e.id, new Set(['x']))).toBe(all);
  const shelf = { itemCount: 2, items: [{ libraryItemId: 'a' }, { libraryItemId: null }] } as unknown as CollectionSummary;
  expect(collectionsWithout([shelf], new Set(['a']))[0]).toMatchObject({ itemCount: 1, items: [{ libraryItemId: null }] });
});
