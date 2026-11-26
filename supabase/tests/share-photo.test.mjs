import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser } from './helpers.mjs';

let owner;
let alice;

before(async () => {
  owner = await createUser('share-owner');
  alice = await createUser('share-alice');
  await admin.query('insert into public.admins (user_id) values ($1)', [owner]);
});
after(() => admin.end());

const addWithPhoto = (uid, name, photo = true) =>
  as(uid, async (q) => {
    await q(`select create_personal_product('Share Brand', $1, 'skincare', 'owned', null, null, $2)`, [
      name,
      photo ? `${uid}/${name.replace(/\W+/g, '-')}.jpg` : null,
    ]);
    return (await q('select id from personal_products where name = $1', [name]))[0].id;
  });

const shared = (id) =>
  as(owner, (q) => q('select admin_get_submission($1) as s', [id])).then((r) => r[0].s.photo_shared);

test('their photo is only offered when they said yes', async () => {
  const no = await addWithPhoto(alice, 'Kept Private');
  const yes = await addWithPhoto(alice, 'Shared Photo');
  const a = await as(alice, (q) => q('select submit_personal_product($1) as id', [no])).then((r) => r[0].id);
  const b = await as(alice, (q) => q('select submit_personal_product($1, p_share_photo => true) as id', [yes])).then((r) => r[0].id);
  assert.equal(await shared(a), false);
  assert.equal(await shared(b), true);
});

test('a yes without a photo of their own means nothing', async () => {
  const p = await addWithPhoto(alice, 'No Photo', false);
  const id = await as(alice, (q) => q('select submit_personal_product($1, p_share_photo => true) as id', [p])).then((r) => r[0].id);
  assert.equal(await shared(id), false);
});

test('sending again can add a yes but never take one away', async () => {
  const p = await addWithPhoto(alice, 'Changed Mind');
  const id = await as(alice, (q) => q('select submit_personal_product($1) as id', [p])).then((r) => r[0].id);
  await as(alice, (q) => q('select submit_personal_product($1, p_share_photo => true)', [p]));
  assert.equal(await shared(id), true);
  await as(alice, (q) => q('select submit_personal_product($1, p_share_photo => false)', [p]));
  assert.equal(await shared(id), true);
});

test('people can read their own answer', async () => {
  const rows = await as(alice, (q) => q(`select name, photo_shared from catalog_submissions where name = 'Shared Photo'`));
  assert.deepEqual(rows, [{ name: 'Shared Photo', photo_shared: true }]);
});
