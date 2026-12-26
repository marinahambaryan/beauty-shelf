import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, LIP_ROSEWOOD, FOUNDATION_HONEY } from './helpers.mjs';

// D127: out of Have, with Empties as it was.
let ana;
let ben;
let item;
const read = (id) => as(ana, (q) => q('select * from library_items where id = $1', [id])).then((r) => r[0]);
const events = (id) => as(ana, (q) => q('select event_type from product_events where library_item_id = $1 order by occurred_at', [id])).then((r) => r.map((e) => e.event_type));
const takeOut = (who, id, version) => as(who, (q) => q('select take_out_of_have($1, $2) as v', [id, version]));

before(async () => {
  ana = await createUser('out-ana');
  ben = await createUser('out-ben');
  item = (await as(ana, (q) => q('select * from add_variant_to_library($1, $2)', [LIP_ROSEWOOD, 'owned'])))[0].library_item_id;
  await as(ana, (q) => q("update library_items set opened_on = '2026-10-01' where id = $1", [item]));
  await as(ana, (q) => q("update library_items set ownership_status = 'finished', finished_at = '2026-12-01' where id = $1", [item]));
  await as(ana, (q) => q("update library_items set ownership_status = 'owned', opened_on = null where id = $1", [item]));
  await as(ana, (q) => q("update library_items set opened_on = '2026-12-10', pack_expires_on = '2028-01-31' where id = $1", [item]));
});
after(() => admin.end());

describe('take_out_of_have (D127)', () => {
  test('someone else can’t, and an old version is refused', async () => {
    const { version } = await read(item);
    await assert.rejects(takeOut(ben, item, version), /not found/);
    await assert.rejects(takeOut(ana, item, version - 1), /version_conflict/);
  });

  test('it leaves Have; the count, the used-up date and the first one’s history stay', async () => {
    const before = await read(item);
    assert.equal(before.times_used_up, 1);
    const [{ v }] = await takeOut(ana, item, before.version);
    const now = await read(item);
    assert.equal(now.version, v);
    assert.equal(now.ownership_status, 'finished');
    assert.equal(now.times_used_up, 1);
    assert.deepEqual(now.finished_at, before.finished_at);
    assert.equal(now.opened_on, null);
    assert.equal(now.pack_expires_on, null);
    assert.deepEqual(await events(item), ['added', 'opened', 'finished']);
  });

  test('using up the next one counts as before', async () => {
    await as(ana, (q) => q("update library_items set ownership_status = 'owned' where id = $1", [item]));
    await as(ana, (q) => q("update library_items set ownership_status = 'finished', finished_at = current_date where id = $1", [item]));
    assert.equal((await read(item)).times_used_up, 2);
  });

  test('one that was never used up is refused', async () => {
    const id = (await as(ana, (q) => q('select * from add_variant_to_library($1, $2)', [FOUNDATION_HONEY, 'owned'])))[0].library_item_id;
    await assert.rejects(takeOut(ana, id, (await read(id)).version), /not_in_empties/);
  });
});
