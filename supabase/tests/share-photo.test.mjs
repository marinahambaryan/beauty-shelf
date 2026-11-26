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

test('their answer is kept: yes, no, or never asked', async () => {
  const asked = await addWithPhoto(alice, 'Never Asked');
  const no = await addWithPhoto(alice, 'Kept Private');
  const yes = await addWithPhoto(alice, 'Shared Photo');
  const send = (p, share) =>
    as(alice, (q) => q('select submit_personal_product($1, p_share_photo => $2) as id', [p, share])).then((r) => r[0].id);
  assert.equal(await shared(await as(alice, (q) => q('select submit_personal_product($1) as id', [asked])).then((r) => r[0].id)), null);
  assert.equal(await shared(await send(no, false)), false);
  assert.equal(await shared(await send(yes, true)), true);
});

test('a yes without a photo of their own means nothing', async () => {
  const p = await addWithPhoto(alice, 'No Photo', false);
  const id = await as(alice, (q) => q('select submit_personal_product($1, p_share_photo => true) as id', [p])).then((r) => r[0].id);
  assert.equal(await shared(id), false);
});

test('sending again can add a yes but never take one away', async () => {
  const p = await addWithPhoto(alice, 'Changed Mind');
  const id = await as(alice, (q) => q('select submit_personal_product($1, p_share_photo => false) as id', [p])).then((r) => r[0].id);
  assert.equal(await shared(id), false);
  await as(alice, (q) => q('select submit_personal_product($1, p_share_photo => true)', [p]));
  assert.equal(await shared(id), true);
  await as(alice, (q) => q('select submit_personal_product($1, p_share_photo => false)', [p]));
  assert.equal(await shared(id), true);
});

test('people can read their own answer', async () => {
  const rows = await as(alice, (q) => q(`select name, photo_shared from catalog_submissions where name = 'Shared Photo'`));
  assert.deepEqual(rows, [{ name: 'Shared Photo', photo_shared: true }]);
});

const photoPath = (name) => admin.query('select image_path from catalog_submissions where name = $1', [name]).then((r) => r.rows[0].image_path);
const canRead = (path) =>
  as(owner, (q) => q(`select count(*)::int as n from storage.objects where bucket_id = 'product-photos' and name = $1`, [path])).then((r) => r[0].n);

test('after review, admins see the photos of catalogue products unless they said no', async () => {
  const product = await as(owner, (q) =>
    q(`select admin_save_product(null, 'Share Brand', 'Linked Serum', 'skincare') as id`),
  ).then((r) => r[0].id);
  const variant = (await admin.query('select id from product_variants where product_id = $1', [product])).rows[0].id;
  const items = {};
  for (const [name, share] of [['Linked Unasked', null], ['Linked No', false]]) {
    const p = await addWithPhoto(alice, name);
    const id = await as(alice, (q) => q('select submit_personal_product($1, p_share_photo => $2) as id', [p, share])).then((r) => r[0].id);
    await admin.query(`insert into storage.objects (bucket_id, name) values ('product-photos', $1)`, [await photoPath(name)]);
    items[name] = id;
  }
  const before = await canRead(await photoPath('Linked No'));
  assert.equal(before, 1, 'readable while it waits');
  for (const id of Object.values(items)) await as(owner, (q) => q('select admin_link_submission($1, $2)', [id, variant]));
  assert.equal(await canRead(await photoPath('Linked Unasked')), 1);
  assert.equal(await canRead(await photoPath('Linked No')), 0);
  const listed = await as(owner, (q) => q('select * from admin_list_product_photos($1)', [product]));
  assert.deepEqual(listed.map((r) => r.photo_shared), [null]);
  await assert.rejects(as(alice, (q) => q('select * from admin_list_product_photos($1)', [product])));
});

test('approving can keep their Polaroid on their shelf', async () => {
  const p = await addWithPhoto(alice, 'Polaroid Kept');
  const id = await as(alice, (q) => q('select submit_personal_product($1) as id', [p])).then((r) => r[0].id);
  await assert.rejects(as(owner, (q) => q('select admin_keep_their_polaroid($1)', [id])), /not_approved/);
  await as(owner, (q) =>
    q(`select admin_approve_submission($1, 'Share Brand', 'Polaroid Kept', 'skincare', null, null, null, null)`, [id]),
  );
  await assert.rejects(as(alice, (q) => q('select admin_keep_their_polaroid($1)', [id])));
  const n = await as(owner, (q) => q('select admin_keep_their_polaroid($1) as n', [id])).then((r) => r[0].n);
  assert.equal(n, 1);
  const rows = await admin.query('select keep_own_photo from library_items where personal_product_id = $1', [p]);
  assert.deepEqual(rows.rows, [{ keep_own_photo: true }]);
});
