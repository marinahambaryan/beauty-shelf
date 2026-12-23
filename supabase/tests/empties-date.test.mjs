import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, FOUNDATION_HONEY, LIP_CINEMA_RED, LIP_ROSEWOOD } from './helpers.mjs';

// D104: adding straight to Empties takes the day from the phone, not the database's UTC day.
let alice;
before(async () => {
  alice = await createUser('empties-date');
});
after(() => admin.end());

// Dates as text, so the test's own time zone can't shift them.
const finishedOf = async (id) =>
  (await as(alice, (q) => q('select finished_at::text as d from library_items where id = $1', [id])))[0].d;
const serverToday = async () => (await admin.query('select current_date::text as d')).rows[0].d;

describe('the used-up date when adding to Empties', () => {
  test('a catalogue product takes the date the app sends', async () => {
    const [r] = await as(alice, (q) =>
      q("select * from add_variant_to_library($1, 'finished', null, null, '2026-03-04')", [LIP_ROSEWOOD]));
    assert.equal(await finishedOf(r.library_item_id), '2026-03-04');
  });

  test('without a date the database still stamps its own; a date far ahead is taken as its own', async () => {
    const [plain] = await as(alice, (q) => q("select * from add_variant_to_library($1, 'finished')", [LIP_CINEMA_RED]));
    assert.equal(await finishedOf(plain.library_item_id), await serverToday());
    const [ahead] = await as(alice, (q) =>
      q("select * from add_variant_to_library($1, 'finished', null, null, current_date + 30)", [FOUNDATION_HONEY]));
    const next = (await admin.query('select (current_date + 1)::text as d')).rows[0].d;
    assert.equal(await finishedOf(ahead.library_item_id), next);
  });

  test('a product added yourself takes it too; Have ignores it', async () => {
    const [done] = await as(alice, (q) =>
      q("select create_personal_product('Small Batch', 'Night Balm', 'skincare', 'finished', null, null, null, null, false, null, null, '2026-05-06') as id"));
    assert.equal(await finishedOf(done.id), '2026-05-06');
    const [have] = await as(alice, (q) =>
      q("select create_personal_product('Small Batch', 'Day Balm', 'skincare', 'owned', null, null, null, null, false, null, null, '2026-05-06') as id"));
    assert.equal(await finishedOf(have.id), null);
  });
});
