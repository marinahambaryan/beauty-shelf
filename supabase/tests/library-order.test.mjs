import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, expectDenied, FOUNDATION_HONEY, LIP_CINEMA_RED, LIP_ROSEWOOD } from './helpers.mjs';

let alice;
let bob;
let ids;

const addVariant = (q, variant, status = 'owned') =>
  q('select * from add_variant_to_library($1, $2)', [variant, status]).then((r) => r[0].library_item_id);
const rows = (uid) =>
  as(uid, (q) => q('select id, position, version, updated_at from library_items where id = any($1) order by position nulls first', [ids]));

before(async () => {
  alice = await createUser('order-alice');
  bob = await createUser('order-bob');
  ids = await as(alice, async (q) => [
    await addVariant(q, LIP_ROSEWOOD),
    await addVariant(q, LIP_CINEMA_RED),
    await addVariant(q, FOUNDATION_HONEY),
  ]);
});
after(() => admin.end());

describe('your own order on Profile', () => {
  test('saving an order sets positions without counting as an edit', async () => {
    const before = await rows(alice);
    const order = [ids[2], ids[0], ids[1]];
    await as(alice, (q) => q('select set_library_order($1, $2)', ['owned', order]));
    const after = await rows(alice);
    assert.deepEqual(after.map((r) => r.id), order);
    for (const r of after) {
      const was = before.find((b) => b.id === r.id);
      assert.equal(r.version, was.version, 'a reorder does not bump the version');
      assert.equal(r.updated_at.getTime(), was.updated_at.getTime());
    }
  });

  test('other edits still bump the version', async () => {
    const [before] = await as(alice, (q) => q('select version from library_items where id = $1', [ids[0]]));
    await as(alice, (q) => q("update library_items set notes = 'x' where id = $1", [ids[0]]));
    const [after] = await as(alice, (q) => q('select version, position from library_items where id = $1', [ids[0]]));
    assert.equal(after.version, before.version + 1);
    assert.equal(after.position, 1, 'and the position stays');
  });

  test('moving to another status clears the position', async () => {
    await as(alice, (q) => q("update library_items set ownership_status = 'finished' where id = $1", [ids[1]]));
    const [row] = await as(alice, (q) => q('select position from library_items where id = $1', [ids[1]]));
    assert.equal(row.position, null);
  });

  test('only your own items in that status move; duplicates are refused; anon cannot call it', async () => {
    await as(bob, (q) => q('select set_library_order($1, $2)', ['owned', [ids[0], ids[2]]]));
    const after = await as(alice, (q) => q('select id, position from library_items where id = $1', [ids[0]]));
    assert.equal(after[0].position, 1, "bob can't reorder alice's items");
    await as(alice, (q) => q('select set_library_order($1, $2)', ['wishlist', [ids[0]]]));
    const still = await as(alice, (q) => q('select position from library_items where id = $1', [ids[0]]));
    assert.equal(still[0].position, 1, 'items in another status are left alone');
    await expectDenied(alice, (q) => q('select set_library_order($1, $2)', ['owned', [ids[0], ids[0]]]), /duplicate/);
    await expectDenied(null, (q) => q('select set_library_order($1, $2)', ['owned', [ids[0]]]), /permission denied/);
    await expectDenied(alice, (q) => q('update library_items set position = 5 where id = $1', [ids[0]]), /permission denied/);
  });
});
