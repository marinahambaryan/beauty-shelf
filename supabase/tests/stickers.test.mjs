import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, expectDenied, FOUNDATION_HONEY, LIP_ROSEWOOD } from './helpers.mjs';

let alice;
let bob;
let item;
let wanted;

before(async () => {
  alice = await createUser('stickers-alice');
  bob = await createUser('stickers-bob');
  [item, wanted] = await as(alice, async (q) => [
    (await q('select * from add_variant_to_library($1, $2)', [LIP_ROSEWOOD, 'owned']))[0].library_item_id,
    (await q('select * from add_variant_to_library($1, $2)', [FOUNDATION_HONEY, 'wishlist']))[0].library_item_id,
  ]);
});
after(() => admin.end());

const row = (id) => as(alice, (q) => q('select ownership_status, on_list, times_used_up from library_items where id = $1', [id])).then((r) => r[0]);
const kinds = (id) =>
  admin.query('select event_type from product_events where library_item_id = $1 order by occurred_at, id', [id]).then((r) => r.rows.map((e) => e.event_type));

describe('a product in several places (D42)', () => {
  test('on your list while you have it, recorded in the history', async () => {
    await as(alice, (q) => q('update library_items set on_list = true where id = $1', [item]));
    assert.deepEqual(await row(item), { ownership_status: 'owned', on_list: true, times_used_up: 0 });
    await as(alice, (q) => q('update library_items set on_list = false where id = $1', [item]));
    await as(alice, (q) => q('update library_items set on_list = true where id = $1', [item]));
    assert.deepEqual((await kinds(item)).slice(-3), ['listed', 'unlisted', 'listed']);
  });

  test('using it up counts, keeps it on your list, and buying it again clears the list', async () => {
    await as(alice, (q) => q("update library_items set ownership_status = 'finished', finished_at = current_date where id = $1", [item]));
    assert.deepEqual(await row(item), { ownership_status: 'finished', on_list: true, times_used_up: 1 });
    // Buying it again: back to Have, keeping the used-up date (D71).
    await as(alice, (q) => q("update library_items set ownership_status = 'owned' where id = $1", [item]));
    assert.deepEqual(await row(item), { ownership_status: 'owned', on_list: false, times_used_up: 1 });
    assert.equal((await kinds(item)).at(-1), 'repurchased', 'clearing the list on buying it again is not its own event');
    await as(alice, (q) => q("update library_items set ownership_status = 'finished', finished_at = current_date where id = $1", [item]));
    assert.equal((await row(item)).times_used_up, 2);
  });

  test('"Not used up?" takes one off the count and its Used up line from the history (D71)', async () => {
    const before = (await kinds(item)).filter((k) => k === 'finished').length;
    await as(alice, (q) => q("update library_items set ownership_status = 'owned', finished_at = null where id = $1", [item]));
    assert.equal((await row(item)).times_used_up, 1);
    assert.equal((await kinds(item)).filter((k) => k === 'finished').length, before - 1);
  });

  test('a product in Want is on your list already; the flag stays off', async () => {
    await as(alice, (q) => q('update library_items set on_list = true where id = $1', [wanted]));
    assert.equal((await row(wanted)).on_list, false);
  });

  test('the count is the database’s: the app cannot write it, and others cannot touch the list', async () => {
    await expectDenied(alice, (q) => q('update library_items set times_used_up = 9 where id = $1', [item]), /permission/);
    const changed = await as(bob, (q) => q('update library_items set on_list = true where id = $1 returning id', [item]));
    assert.equal(changed.length, 0);
  });
});
