import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, expectDenied, FOUNDATION_HONEY, LIP_ROSEWOOD } from './helpers.mjs';

// D111: when a product arrived where it is, so Profile's "Recently added" puts a moved one first.
let ana;
let had;
let wanted;
const at = (id) =>
  as(ana, (q) => q('select moved_in_at, listed_at from library_items where id = $1', [id])).then((r) => r[0]);
const pause = () => new Promise((r) => setTimeout(r, 20));

before(async () => {
  ana = await createUser('moved-ana');
  had = (await as(ana, (q) => q('select * from add_variant_to_library($1, $2)', [LIP_ROSEWOOD, 'owned'])))[0].library_item_id;
  await pause();
  wanted = (await as(ana, (q) => q('select * from add_variant_to_library($1, $2)', [FOUNDATION_HONEY, 'wishlist'])))[0].library_item_id;
});
after(() => admin.end());

describe('moved_in_at and listed_at (D111)', () => {
  test('a product moved from Want to Have counts as just arrived in Have', async () => {
    const before = await at(had);
    await pause();
    await as(ana, (q) => q("update library_items set ownership_status = 'owned' where id = $1", [wanted]));
    const moved = await at(wanted);
    assert.ok(moved.moved_in_at > before.moved_in_at, 'newer than the one that was already in Have');
  });

  test('editing a note or a date does not move it', async () => {
    const before = (await at(had)).moved_in_at;
    await pause();
    await as(ana, (q) => q("update library_items set notes = 'AM', opened_on = current_date where id = $1", [had]));
    assert.deepEqual((await at(had)).moved_in_at, before);
  });

  test('using it up and bringing it back from Archived both count as arriving', async () => {
    const t0 = (await at(had)).moved_in_at;
    await pause();
    await as(ana, (q) => q("update library_items set ownership_status = 'finished', finished_at = current_date where id = $1", [had]));
    const t1 = (await at(had)).moved_in_at;
    assert.ok(t1 > t0);
    await as(ana, (q) => q('update library_items set archived_at = now() where id = $1', [had]));
    await pause();
    await as(ana, (q) => q('update library_items set archived_at = null where id = $1', [had]));
    assert.ok((await at(had)).moved_in_at > t1);
  });

  test('listed_at is when it went on the list, and goes when it comes off', async () => {
    assert.equal((await at(wanted)).listed_at, null);
    await as(ana, (q) => q('update library_items set on_list = true where id = $1', [wanted]));
    const listed = (await at(wanted)).listed_at;
    assert.ok(listed);
    await pause();
    await as(ana, (q) => q("update library_items set notes = 'buy in Jan' where id = $1", [wanted]));
    assert.deepEqual((await at(wanted)).listed_at, listed, 'other edits keep it');
    await as(ana, (q) => q('update library_items set on_list = false where id = $1', [wanted]));
    assert.equal((await at(wanted)).listed_at, null);
  });

  test('only the database writes them', async () => {
    await expectDenied(ana, (q) => q("update library_items set moved_in_at = now() - interval '1 year' where id = $1", [wanted]), /permission|denied/);
    await expectDenied(ana, (q) => q('update library_items set listed_at = now() where id = $1', [wanted]), /permission|denied/);
  });
});
