import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser } from './helpers.mjs';

// D87: a photo found online goes with the product into the catalogue, for admins and the
// catalogue-photo function; their own camera photo only when they said yes.
let owner;
let ana;

before(async () => {
  owner = await createUser('found-owner');
  ana = await createUser('found-ana');
  await admin.query('insert into public.admins (user_id) values ($1)', [owner]);
});
after(() => admin.end());

async function add(name, { fromShop, share = null }) {
  const path = `${ana}/${name.replace(/\W+/g, '-')}.jpg`;
  await admin.query(`insert into storage.objects (bucket_id, name) values ('product-photos', $1)`, [path]);
  return as(ana, async (q) => {
    const item = (
      await q(`select create_personal_product('Found Brand', $1, 'skincare', 'owned', null, null, $2, null, $3) as id`, [
        name,
        path,
        fromShop,
      ])
    )[0].id;
    const pp = (await q('select personal_product_id as id from library_items where id = $1', [item]))[0].id;
    const product = (await q('select add_to_catalogue($1, p_share_photo => $2) as id', [pp, share]))[0].id;
    return { path, product };
  });
}

const submission = (path) =>
  admin.query('select image_path, photo_from_shop, photo_shared from catalog_submissions where image_path = $1', [path]).then((r) => r.rows[0]);
const adminCanRead = (path) =>
  as(owner, (q) => q(`select count(*)::int as n from storage.objects where bucket_id = 'product-photos' and name = $1`, [path])).then(
    (r) => r[0].n,
  );

test('a photo found online goes with the product, and admins can see it', async () => {
  const { path, product } = await add('Found Serum', { fromShop: true });
  assert.deepEqual(await submission(path), { image_path: path, photo_from_shop: true, photo_shared: false });
  assert.equal(await adminCanRead(path), 1);
  const listed = await as(owner, (q) => q('select * from admin_list_product_photos($1)', [product]));
  assert.equal(listed.length, 1);
  assert.equal(listed[0].photo_from_shop, true);
  const recent = await as(owner, (q) => q('select has_their_photo from admin_recently_added() where product_id = $1', [product]));
  assert.equal(recent[0].has_their_photo, true);
});

test('their own photo still needs a yes', async () => {
  const no = await add('Own Photo No', { fromShop: false, share: false });
  const yes = await add('Own Photo Yes', { fromShop: false, share: true });
  assert.equal(await adminCanRead(no.path), 0);
  assert.equal(await adminCanRead(yes.path), 1);
});

test('products without a photo that an add brought one for are listed for admins', async () => {
  const { product } = await add('Found Toner', { fromShop: true });
  const rows = await as(owner, (q) => q('select * from admin_products_missing_photo()'));
  assert(rows.some((r) => r.product_id === product && r.photo_from_shop));
  await assert.rejects(as(ana, (q) => q('select * from admin_products_missing_photo()')));
});
