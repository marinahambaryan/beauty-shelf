import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, expectDenied, FOUNDATION_HONEY, LIP_ROSEWOOD } from './helpers.mjs';

let alice;
let bob;
let item;
let other;

before(async () => {
  alice = await createUser('archive-alice');
  bob = await createUser('archive-bob');
  [item, other] = await as(alice, async (q) => [
    (await q('select * from add_variant_to_library($1, $2)', [LIP_ROSEWOOD, 'owned']))[0].library_item_id,
    (await q('select * from add_variant_to_library($1, $2)', [FOUNDATION_HONEY, 'owned']))[0].library_item_id,
  ]);
});
after(() => admin.end());

const events = (id) =>
  admin.query('select event_type, metadata from product_events where library_item_id = $1 order by occurred_at, id', [id]).then((r) => r.rows);

describe('archiving a product', () => {
  test('archive with a reason and a note, then bring it back; both are in its history', async () => {
    await as(alice, (q) =>
      q("update library_items set archived_at = now(), archive_reason = 'expired', archive_note = 'barely used it' where id = $1", [item]),
    );
    const [row] = await as(alice, (q) => q('select archived_at, archive_reason, archive_note, ownership_status from library_items where id = $1', [item]));
    assert.ok(row.archived_at);
    assert.equal(row.archive_reason, 'expired');
    assert.equal(row.ownership_status, 'owned', 'status is kept');
    await as(alice, (q) => q('update library_items set archived_at = null, archive_reason = null, archive_note = null where id = $1', [item]));
    const ev = (await events(item)).map((e) => e.event_type);
    assert.deepEqual(ev.slice(-2), ['archived', 'restored']);
    const archived = (await events(item)).find((e) => e.event_type === 'archived');
    assert.deepEqual(archived.metadata, { reason: 'expired' });
  });

  test('a reason is optional', async () => {
    await as(alice, (q) => q('update library_items set archived_at = now() where id = $1', [item]));
    await as(alice, (q) => q('update library_items set archived_at = null where id = $1', [item]));
  });

  test('lent keeps who has it and a reminder date; lent_to needs the lent reason', async () => {
    await as(alice, (q) =>
      q("update library_items set archived_at = now(), archive_reason = 'lent', lent_to = 'Ani', remind_on = current_date + 30 where id = $1", [item]),
    );
    await expectDenied(alice, (q) => q("update library_items set archive_reason = 'expired' where id = $1", [item]), /check/);
    await as(alice, (q) =>
      q('update library_items set archived_at = null, archive_reason = null, lent_to = null, remind_on = null where id = $1', [item]),
    );
  });

  test('reasons, notes and names are checked', async () => {
    await expectDenied(alice, (q) => q("update library_items set archived_at = now(), archive_reason = 'bored' where id = $1", [item]), /check/);
    await expectDenied(alice, (q) => q('update library_items set archived_at = now(), archive_note = $2 where id = $1', [item, 'x'.repeat(141)]), /check/);
    await expectDenied(alice, (q) => q("update library_items set archive_reason = 'expired' where id = $1", [item]), /check/);
  });

  test('archiving takes it off the routine shelf', async () => {
    const [{ id: shelf }] = await as(alice, (q) => q("insert into collections (type, name) values ('shelf', 'Routine') returning id"));
    await as(alice, (q) => q('insert into collection_items (collection_id, library_item_id) values ($1, $2), ($1, $3)', [shelf, item, other]));
    await as(alice, (q) => q('update library_items set archived_at = now() where id = $1', [item]));
    const left = await as(alice, (q) => q('select library_item_id from collection_items where collection_id = $1', [shelf]));
    assert.deepEqual(left.map((r) => r.library_item_id), [other]);
  });

  test("nobody can archive someone else's product", async () => {
    await as(bob, (q) => q('update library_items set archived_at = now() where id = $1', [other]));
    const [row] = await as(alice, (q) => q('select archived_at from library_items where id = $1', [other]));
    assert.equal(row.archived_at, null);
  });
});
