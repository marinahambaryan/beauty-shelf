import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, expectDenied } from './helpers.mjs';

// A seeded product: Matte Revolution Lipstick.
const PRODUCT = 'a0000000-0000-4000-8000-000000000001';

let owner;
let alice;

before(async () => {
  owner = await createUser('links-owner');
  alice = await createUser('links-alice');
  await admin.query('insert into public.admins (user_id) values ($1)', [owner]);
});
after(() => admin.end());

const add = (url, shop) =>
  as(owner, (q) => q('select admin_save_product_link(null, $1, $2, $3) as id', [PRODUCT, url, shop])).then((r) => r[0].id);
const shops = () =>
  as(alice, (q) => q('select shop from product_links where product_id = $1 order by sort_order, created_at', [PRODUCT])).then((r) =>
    r.map((l) => l.shop),
  );

describe('where to buy (D44)', () => {
  test('admins add links in order; everyone signed in reads them', async () => {
    await add('https://www.sephora.com/product/matte-revolution', 'Sephora');
    const boots = await add('https://www.boots.com/matte-revolution', 'Boots');
    await add('https://www.charlottetilbury.com/matte-revolution', 'Charlotte Tilbury');
    assert.deepEqual(await shops(), ['Sephora', 'Boots', 'Charlotte Tilbury']);

    await as(owner, (q) => q('select admin_move_product_link($1, -1)', [boots]));
    assert.deepEqual(await shops(), ['Boots', 'Sephora', 'Charlotte Tilbury']);
    await as(owner, (q) => q('select admin_move_product_link($1, -1)', [boots]));
    assert.deepEqual(await shops(), ['Boots', 'Sephora', 'Charlotte Tilbury'], 'the first one stays first');

    const product = await as(owner, (q) => q('select admin_get_product($1) as p', [PRODUCT])).then((r) => r[0].p);
    assert.deepEqual(product.links.map((l) => l.shop), ['Boots', 'Sephora', 'Charlotte Tilbury']);

    await as(owner, (q) => q('select admin_delete_product_link($1)', [boots]));
    assert.deepEqual(await shops(), ['Sephora', 'Charlotte Tilbury']);
  });

  test('only full https links, named, and not twice', async () => {
    await expectDenied(owner, (q) => q('select admin_save_product_link(null, $1, $2, $3)', [PRODUCT, 'http://shop.test/x', 'Shop']), /bad_link/);
    await expectDenied(owner, (q) => q('select admin_save_product_link(null, $1, $2, $3)', [PRODUCT, 'https://shop.test/x', '  ']), /bad_shop/);
    const id = await add('https://www.boots.com/again', 'Boots');
    await expectDenied(
      owner,
      (q) => q('select admin_save_product_link(null, $1, $2, $3)', [PRODUCT, 'https://www.sephora.com/product/matte-revolution', 'Sephora']).then(() =>
        q('select admin_save_product_link($1, $2, $3, $4)', [id, PRODUCT, 'https://www.sephora.com/product/matte-revolution', 'Boots'])),
      /duplicate_link/,
    );
  });

  test('people cannot change links themselves', async () => {
    await expectDenied(alice, (q) => q("insert into product_links (product_id, url, shop) values ($1, 'https://x.test/a', 'X')", [PRODUCT]), /permission denied/);
    await expectDenied(alice, (q) => q('delete from product_links'), /permission denied/);
    await expectDenied(null, (q) => q('select * from product_links'), /permission denied/);
  });

  test('a new photo replaces the credit and the weak-photo flag', async () => {
    await admin.query("update products set image_credit = 'Photo: Open Beauty Facts contributors · CC BY-SA', image_needs_review = true where id = $1", [PRODUCT]);
    await as(owner, (q) => q("select admin_set_product_image($1, 'catalog-images/lip-1234.webp', null)", [PRODUCT]));
    let p = (await admin.query('select image_url, image_credit, image_needs_review from products where id = $1', [PRODUCT])).rows[0];
    assert.deepEqual(p, { image_url: 'catalog-images/lip-1234.webp', image_credit: null, image_needs_review: false });

    await as(owner, (q) => q("select admin_set_product_image($1, 'catalog-images/obf-1.jpg', 'Photo: Open Beauty Facts contributors · CC BY-SA')", [PRODUCT]));
    p = (await admin.query('select image_credit from products where id = $1', [PRODUCT])).rows[0];
    assert.match(p.image_credit, /Open Beauty Facts/);
    await expectDenied(owner, (q) => q("select admin_set_product_image($1, 'https://elsewhere.test/a.jpg', null)", [PRODUCT]), /bad_image/);

    await as(owner, (q) => q('select admin_clear_product_image($1)', [PRODUCT]));
    p = (await admin.query('select image_url, image_credit from products where id = $1', [PRODUCT])).rows[0];
    assert.deepEqual(p, { image_url: null, image_credit: null });
  });
});
