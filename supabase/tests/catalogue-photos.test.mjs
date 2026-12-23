import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, expectDenied } from './helpers.mjs';

// D107: what each catalogue photo is used by, and swapping a file for a smaller copy.
let boss;
let ana;
let product;
let variant;

const file = (name, bytes, mimetype = 'image/png') =>
  admin.query(
    `insert into storage.objects (bucket_id, name, metadata) values ('catalog-images', $1, jsonb_build_object('size', $2::bigint, 'mimetype', $3::text))`,
    [name, bytes, mimetype],
  );
const report = (names = null) => as(boss, (q) => q('select * from admin_catalog_photos($1)', [names]));

before(async () => {
  [boss, ana] = await Promise.all([createUser('photos-boss'), createUser('photos-ana')]);
  await admin.query('insert into public.admins (user_id) values ($1)', [boss]);
  await admin.query("insert into storage.buckets (id, name, public) values ('catalog-images', 'catalog-images', true) on conflict do nothing");
  product = (await as(boss, (q) => q(`select admin_save_product(null, 'Photo Label', 'Big Cut Cream', 'skincare') as id`)))[0].id;
  variant = (await admin.query('select id from product_variants where product_id = $1', [product])).rows[0].id;
  await file('big-cut-cream-1.png', 300_000);
  await file('big-cut-cream-1.webp', 25_000, 'image/webp');
  await file('obf-123.jpg', 900_000, 'image/jpeg');
  await admin.query("update products set image_url = 'catalog-images/big-cut-cream-1.png', image_credit = 'By someone', image_needs_review = true where id = $1", [product]);
  await admin.query("update product_variants set image_url = 'catalog-images/big-cut-cream-1.png' where id = $1", [variant]);
});
after(() => admin.end());

describe('catalogue photos', () => {
  test('each file says how big it is and what uses it; admins only', async () => {
    const rows = await report(['big-cut-cream-1.png', 'obf-123.jpg']);
    const big = rows.find((r) => r.name === 'big-cut-cream-1.png');
    const obf = rows.find((r) => r.name === 'obf-123.jpg');
    assert.equal(Number(big.bytes), 300_000);
    assert.deepEqual([big.products, big.variants], [1, 1]);
    assert.deepEqual([obf.products, obf.variants], [0, 0], 'nothing uses it');
    await expectDenied(ana, (q) => q('select * from admin_catalog_photos()'), /not_admin|admin/);
  });

  test('a smaller copy takes the old one’s place everywhere, keeping credit and "needs a look"', async () => {
    const n = (await as(boss, (q) =>
      q("select admin_replace_catalog_photo('catalog-images/big-cut-cream-1.png', 'catalog-images/big-cut-cream-1.webp', 300000, 25000) as n")))[0].n;
    assert.equal(n, 2);
    const log = (await admin.query("select summary, target_type, target_id from admin_activity where action = 'photo.smaller' order by created_at desc limit 1")).rows[0];
    assert.deepEqual(log, { summary: 'Made the photo of Photo Label Big Cut Cream smaller (293 kB → 24 kB)', target_type: 'product', target_id: product },
      'Activity names the product (D108), not the files');
    const p = (await admin.query('select image_url, image_credit, image_needs_review from products where id = $1', [product])).rows[0];
    assert.deepEqual(p, { image_url: 'catalog-images/big-cut-cream-1.webp', image_credit: 'By someone', image_needs_review: true });
    const v = (await admin.query('select image_url from product_variants where id = $1', [variant])).rows[0];
    assert.equal(v.image_url, 'catalog-images/big-cut-cream-1.webp');
    const [old] = await report(['big-cut-cream-1.png']);
    assert.deepEqual([old.products, old.variants], [0, 0], 'the old file is now unused');
  });

  test('admins can see catalogue files in storage, so the console can delete them; others can’t', async () => {
    const rows = (uid) => as(uid, (q) => q("select name from storage.objects where bucket_id = 'catalog-images' and name = 'obf-123.jpg'"));
    assert.equal((await rows(boss)).length, 1);
    assert.equal((await rows(ana)).length, 0);
    const gone = await as(boss, (q) => q("delete from storage.objects where bucket_id = 'catalog-images' and name = 'obf-123.jpg' returning name"));
    assert.equal(gone.length, 1, 'with read and delete, an admin really deletes it');
  });

  test('deleting unused photos leaves one line in Activity; admins only (D108)', async () => {
    await as(boss, (q) => q('select admin_log_unused_photos_deleted(66, 28311552)'));
    await as(boss, (q) => q('select admin_log_unused_photos_deleted(0, 0)'));
    const lines = (await admin.query("select summary from admin_activity where action = 'photo.deleted_unused'")).rows.map((r) => r.summary);
    assert.deepEqual(lines, ['Deleted 66 unused catalogue photos (27 MB)'], 'nothing is logged when nothing went');
    await expectDenied(ana, (q) => q('select admin_log_unused_photos_deleted(1, 1)'), /not_admin|admin/);
  });

  test('refuses a file that isn’t there, odd paths, and non-admins', async () => {
    await expectDenied(boss, (q) =>
      q("select admin_replace_catalog_photo('catalog-images/big-cut-cream-1.webp', 'catalog-images/nope.webp')"), /not_found/);
    await expectDenied(boss, (q) =>
      q("select admin_replace_catalog_photo('catalog-images/big-cut-cream-1.webp', 'product-photos/x.webp')"), /bad_image/);
    await expectDenied(ana, (q) =>
      q("select admin_replace_catalog_photo('catalog-images/big-cut-cream-1.png', 'catalog-images/big-cut-cream-1.webp')"), /not_admin|admin/);
  });
});
