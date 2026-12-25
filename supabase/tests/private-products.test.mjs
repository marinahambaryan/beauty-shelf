import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser } from './helpers.mjs';

// D88: a product someone adds is theirs (and anyone's who adds it too) until an admin publishes it.
let boss;
let ana;
let ben;
let cleo;

before(async () => {
  [boss, ana, ben, cleo] = await Promise.all(['pp-boss', 'pp-ana', 'pp-ben', 'pp-cleo'].map(createUser));
  await admin.query('insert into public.admins (user_id) values ($1)', [boss]);
});
after(() => admin.end());

async function add(uid, name, photo = null) {
  return as(uid, async (q) => {
    const item = (await q(`select create_personal_product('Private Brand', $1, 'skincare', 'owned', null, null, $2) as id`, [name, photo]))[0].id;
    const pp = (await q('select personal_product_id as id from library_items where id = $1', [item]))[0].id;
    const product = (await q('select add_to_catalogue($1) as id', [pp]))[0].id;
    return { item, product };
  });
}
const sees = (uid, product) => as(uid, (q) => q('select count(*)::int as n from products where id = $1', [product])).then((r) => r[0].n === 1);
const finds = (uid, query) => as(uid, (q) => q('select product_name from search_catalog($1)', [query])).then((r) => r.map((x) => x.product_name));

test('a new product is private: the person who added it sees it, others do not find it', async () => {
  const { product } = await add(ana, 'Quiet Serum');
  assert.equal(await sees(ana, product), true);
  assert.deepEqual(await finds(ana, 'quiet serum'), ['Quiet Serum']);
  assert.equal(await sees(ben, product), false);
  assert.deepEqual(await finds(ben, 'quiet serum'), []);
  const row = await admin.query('select is_public, published_at from products where id = $1', [product]);
  assert.deepEqual(row.rows[0], { is_public: false, published_at: null });
});

test('a second person adding the same product joins it and can see it', async () => {
  const first = await add(ana, 'Shared Toner');
  const second = await add(ben, 'Shared Toner');
  assert.equal(second.product, first.product);
  assert.equal(await sees(ben, first.product), true);
  assert.equal(await sees(cleo, first.product), false);
});

test('seeing a private product goes with having it, whichever way, and stops when you don\u2019t (D105)', async () => {
  const { product } = await add(ana, 'Rule Balm');
  // Admins see every product; their own library doesn't matter.
  assert.equal(await sees(boss, product), true);
  // Ben adds it from the catalogue (as a shade, not by typing it in): he sees it, with its shade.
  const [variant] = (await admin.query('select id from product_variants where product_id = $1', [product])).rows;
  const [li] = await as(ben, (q) => q("select * from add_variant_to_library($1, 'wishlist')", [variant.id]));
  assert.equal(await sees(ben, product), true);
  assert.equal((await as(ben, (q) => q('select count(*)::int as n from product_variants where product_id = $1', [product])))[0].n, 1);
  // Cleo never had it: not the product, not its shades.
  assert.equal(await sees(cleo, product), false);
  assert.equal((await as(cleo, (q) => q('select count(*)::int as n from product_variants where product_id = $1', [product])))[0].n, 0);
  // Ben removes it: it's hidden from him again (Ana still has it, so it stays in the catalogue).
  await as(ben, (q) => q('delete from library_items where id = $1', [li.library_item_id]));
  assert.equal(await sees(ben, product), false);
  assert.deepEqual(await finds(ben, 'rule balm'), []);
});

test('publishing makes it findable and tells the people who have it', async () => {
  const { item, product } = await add(ana, 'Bright Cream');
  const queue = await as(boss, (q) => q('select product_id, owners from admin_private_products()'));
  assert(queue.some((r) => r.product_id === product && r.owners === 1));
  const before = await as(boss, (q) => q('select admin_count_to_publish() as n')).then((r) => r[0].n);
  await as(boss, (q) => q('select admin_publish_product($1)', [product]));
  assert.equal(await as(boss, (q) => q('select admin_count_to_publish() as n')).then((r) => r[0].n), before - 1);
  assert.deepEqual(await finds(cleo, 'bright cream'), ['Bright Cream']);
  const ev = await admin.query(`select count(*)::int as n from product_events where library_item_id = $1 and event_type = 'catalogued'`, [item]);
  assert.equal(ev.rows[0].n, 1);
});

test('removing a product you added: a private one goes from the catalogue, a public one stays (D125)', async () => {
  const mine = await add(ana, 'Undone Mist');
  const shared = await add(ana, 'Published Mist');
  await as(boss, (q) => q('select admin_publish_product($1)', [shared.product]));
  for (const { item } of [mine, shared]) await as(ana, (q) => q('delete from library_items where id = $1', [item]));
  const left = await admin.query('select id from products where id = any($1)', [[mine.product, shared.product]]);
  assert.deepEqual(left.rows.map((r) => r.id), [shared.product]);
  assert.deepEqual(await finds(cleo, 'published mist'), ['Published Mist']);
});

test('kept private: out of the queue, with hints when more people add it or it changes', async () => {
  const { product } = await add(ana, 'Odd Balm');
  await as(boss, (q) => q('select admin_keep_private($1, $2)', [product, 'too vague']));
  let kept = await as(boss, (q) => q('select * from admin_private_products(true) where product_id = $1', [product]));
  assert.equal(kept[0].kept_private_note, 'too vague');
  assert.equal(kept[0].more_owners, 0);
  assert.equal(kept[0].name_changed, false);
  const queue = await as(boss, (q) => q('select product_id from admin_private_products() where product_id = $1', [product]));
  assert.equal(queue.length, 0);

  await add(ben, 'Odd Balm');
  await admin.query(`update products set name = 'Odd Balm Rich', image_url = 'x.webp' where id = $1`, [product]);
  kept = await as(boss, (q) => q('select * from admin_private_products(true) where product_id = $1', [product]));
  assert.equal(kept[0].more_owners, 1);
  assert.equal(kept[0].name_changed, true);
  assert.equal(kept[0].photo_added, true);
});

test('a public product can be made private again', async () => {
  const { product } = await add(ana, 'Second Thoughts Mist');
  await as(boss, (q) => q('select admin_publish_product($1)', [product]));
  assert.equal(await sees(cleo, product), true);
  await as(boss, (q) => q('select admin_keep_private($1)', [product]));
  assert.equal(await sees(cleo, product), false);
  assert.equal(await sees(ana, product), true);
});

test('only admins decide', async () => {
  const { product } = await add(ana, 'Not Yours Gel');
  await assert.rejects(as(ana, (q) => q('select admin_publish_product($1)', [product])), /not_admin/);
  await assert.rejects(as(ana, (q) => q('select admin_keep_private($1)', [product])), /not_admin/);
  await assert.rejects(as(ana, (q) => q('select * from admin_private_products()')), /not_admin/);
});

test('products made before stay public', async () => {
  const r = await admin.query('select count(*)::int as n from products where not is_public and created_at < now() - interval \'1 hour\'');
  assert.equal(r.rows[0].n, 0);
});

test('a shade gets its own photo (D91)', async () => {
  const { product } = await add(ana, 'Two Shade Gloss');
  const v = (await admin.query('select id from product_variants where product_id = $1 limit 1', [product])).rows[0].id;
  await assert.rejects(as(ana, (q) => q('select admin_set_variant_image($1, $2)', [v, 'catalog-images/x.webp'])), /not_admin/);
  await as(boss, (q) => q('select admin_set_variant_image($1, $2)', [v, 'catalog-images/x.webp']));
  const got = await as(boss, (q) => q('select admin_get_product($1) as p', [product]));
  assert(got[0].p.variants.some((x) => x.id === v && x.image_url === 'catalog-images/x.webp'));
  await as(boss, (q) => q('select admin_set_variant_image($1, null)', [v]));
  assert.equal((await admin.query('select image_url from product_variants where id = $1', [v])).rows[0].image_url, null);
});

test('a product found on the web can wait in To decide with why (D93)', async () => {
  const id = await as(boss, (q) => q(`select admin_save_product(null, 'Web Brand', 'Web Serum', 'skincare') as id`)).then((r) => r[0].id);
  assert.equal((await admin.query('select is_public from products where id = $1', [id])).rows[0].is_public, true);
  await as(boss, (q) => q('select admin_hold_for_review($1, $2)', [id, 'Photo has two products']));
  const row = await as(boss, (q) => q('select * from admin_private_products() where product_id = $1', [id]));
  assert.equal(row[0].review_note, 'Photo has two products');
  assert.equal(row[0].owners, 0);
  await as(boss, (q) => q('select admin_publish_product($1)', [id]));
  assert.equal((await admin.query('select review_note from products where id = $1', [id])).rows[0].review_note, null);
  await assert.rejects(as(ana, (q) => q('select admin_hold_for_review($1)', [id])), /not_admin/);
});

test('saved searches are for admins only (D94)', async () => {
  const batch = await as(boss, (q) => q(`insert into import_batches (brand) values ('Saved Brand') returning id`)).then((r) => r[0].id);
  await as(boss, (q) => q(`insert into import_items (batch_id, key, found) values ($1, 'k1', '{"name":"x"}')`, [batch]));
  assert.equal((await as(ana, (q) => q('select count(*)::int as n from import_items'))).at(0).n, 0);
  await assert.rejects(as(ana, (q) => q(`insert into import_batches (brand) values ('Nope')`)));
  assert.equal((await as(boss, (q) => q('select count(*)::int as n from import_items where batch_id = $1', [batch]))).at(0).n, 1);
});

test('brand pages: other names join the brand, and two brands merge (D97)', async () => {
  const one = await as(boss, (q) => q(`select admin_save_brand(null, 'Alias Brand') as id`)).then((r) => r[0].id);
  await as(boss, (q) => q(`select admin_save_brand_details($1, array['ALIAS BRAND KR', '알리아스'], 'aliasbrand.com', array['https://shop.example/alias'])`, [one]));
  const viaAlias = await as(boss, (q) => q(`select admin_save_product(null, '알리아스', 'Alias Serum', 'skincare') as id`)).then((r) => r[0].id);
  assert.equal((await admin.query('select brand_id from products where id = $1', [viaAlias])).rows[0].brand_id, one);

  const two = await as(boss, (q) => q(`select admin_save_brand(null, 'Alias Brand Global') as id`)).then((r) => r[0].id);
  await as(boss, (q) => q(`select admin_save_product(null, 'Alias Brand Global', 'Alias Serum', 'skincare')`));
  await as(boss, (q) => q(`select admin_save_product(null, 'Alias Brand Global', 'Alias Toner', 'skincare')`));
  await assert.rejects(as(boss, (q) => q(`select admin_save_brand_details($1, array['Alias Brand Global'], null, null)`, [one])), /alias_is_brand/);
  const moved = await as(boss, (q) => q('select admin_merge_brands($1, $2) as n', [two, one])).then((r) => r[0].n);
  assert.equal(moved, 2);
  const b = (await admin.query('select aliases from brands where id = $1', [one])).rows[0];
  assert(b.aliases.includes('Alias Brand Global'));
  const live = await admin.query(`select name from products where brand_id = $1 and catalog_status = 'active' order by name`, [one]);
  assert.deepEqual(live.rows.map((r) => r.name), ['Alias Serum', 'Alias Toner']);
  await assert.rejects(as(ana, (q) => q('select admin_merge_brands($1, $2)', [one, two])), /not_admin/);
});
