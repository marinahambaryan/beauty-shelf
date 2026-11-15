import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser } from './helpers.mjs';

let owner;
let carla;
const one = (rows) => Object.values(rows[0])[0];

before(async () => {
  await admin.query('alter table auth.users add column if not exists last_sign_in_at timestamptz');
  await admin.query('alter table auth.users add column if not exists banned_until timestamptz');
  owner = await createUser('ls-owner');
  carla = await createUser('ls-carla');
  await admin.query('insert into public.admins (user_id) values ($1)', [owner]);
});
after(() => admin.end());

const addFromLink = (uid, name, url = 'https://glowmart.example/p/dew') =>
  as(uid, async (q) => {
    const item = await q("select create_personal_product('Selin Test', $1, 'skincare', 'owned', '150 ml', null, null, $2) as id", [name, url]).then(one);
    const pp = (await q('select personal_product_id from library_items where id = $1', [item]))[0].personal_product_id;
    return { item, pp };
  });

describe('suggestions from a link (D38)', () => {
  test('keep the link, the page photo addresses and the barcode', async () => {
    const { pp } = await addFromLink(carla, 'Dew Drops Toner LS');
    const pics = ['https://cdn.example/1.jpg', 'javascript:alert(1)', 'https://cdn.example/2.jpg'];
    const sub = await as(carla, (q) => q('select submit_personal_product($1, null, $2, $3)', [pp, pics, '0123456789012'])).then(one);
    const [row] = await admin.query('select source_url, page_image_urls, barcode from catalog_submissions where id = $1', [sub]).then((r) => r.rows);
    assert.equal(row.source_url, 'https://glowmart.example/p/dew');
    assert.deepEqual(row.page_image_urls, ['https://cdn.example/1.jpg', 'https://cdn.example/2.jpg']);
    assert.equal(row.barcode, '0123456789012');
    const mine = await as(carla, (q) => q('select source_url, barcode from catalog_submissions where id = $1', [sub]));
    assert.equal(mine[0].source_url, 'https://glowmart.example/p/dew');
  });

  test('products added by hand send no page photos', async () => {
    const pp = await as(carla, async (q) => {
      const item = await q("select create_personal_product('Hand Made', 'Balm LS', 'body', 'owned') as id").then(one);
      return (await q('select personal_product_id from library_items where id = $1', [item]))[0].personal_product_id;
    });
    const sub = await as(carla, (q) => q('select submit_personal_product($1, null, $2)', [pp, ['https://cdn.example/x.jpg']])).then(one);
    const [row] = await admin.query('select page_image_urls from catalog_submissions where id = $1', [sub]).then((r) => r.rows);
    assert.equal(row.page_image_urls, null);
  });

  test('approving sets the chosen image and barcode, and tells the person', async () => {
    const { item, pp } = await addFromLink(carla, 'Approve Me LS');
    const sub = await as(carla, (q) => q('select submit_personal_product($1, null, null, $2)', [pp, '1234567890128'])).then(one);
    const product = await as(owner, (q) =>
      q("select admin_approve_submission($1, 'Selin Test', 'Approve Me LS', 'skincare', null, null, 'shade', 'catalog-images/approve-me.webp')", [sub]),
    ).then(one);
    const [p] = await admin.query('select image_url from products where id = $1', [product]).then((r) => r.rows);
    assert.equal(p.image_url, 'catalog-images/approve-me.webp');
    const [v] = await admin.query('select barcode from product_variants where product_id = $1', [product]).then((r) => r.rows);
    assert.equal(v.barcode, '1234567890128');
    const ev = await admin.query("select event_type from product_events where library_item_id = $1 and event_type = 'catalogued'", [item]);
    assert.equal(ev.rowCount, 1);
  });

  test('linking to an existing product also tells the person', async () => {
    const { item, pp } = await addFromLink(carla, 'Link Me LS');
    const sub = await as(carla, (q) => q('select submit_personal_product($1)', [pp])).then(one);
    const [variant] = await admin.query('select id from product_variants limit 1').then((r) => r.rows);
    await as(owner, (q) => q('select admin_link_submission($1, $2)', [sub, variant.id]));
    const ev = await admin.query("select 1 from product_events where library_item_id = $1 and event_type = 'catalogued'", [item]);
    assert.equal(ev.rowCount, 1);
  });
});
