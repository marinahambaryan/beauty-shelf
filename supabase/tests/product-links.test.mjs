import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, expectDenied } from './helpers.mjs';

let alice;

before(async () => {
  alice = await createUser('link-alice');
});
after(() => admin.end());

const create = (q, url) =>
  q("select create_personal_product('Selin', 'Dew Drops Toner', 'skincare', 'owned', '150 ml', null, null, $1) as id", [url]).then(
    (r) => r[0].id,
  );

describe('products added from a link', () => {
  test('the link is kept with the product', async () => {
    const id = await as(alice, (q) => create(q, 'https://glowmart.example/p/dew-drops'));
    const [row] = await as(alice, (q) =>
      q('select pp.source_url from library_items li join personal_products pp on pp.id = li.personal_product_id where li.id = $1', [id]),
    );
    assert.equal(row.source_url, 'https://glowmart.example/p/dew-drops');
  });

  test('the old call without a link still works', async () => {
    const [row] = await as(alice, (q) =>
      q("select create_personal_product('Selin', 'Mist', 'skincare', 'wishlist') as id"),
    );
    assert.ok(row.id);
  });

  test('only http(s) links are accepted', async () => {
    await expectDenied(alice, (q) => create(q, 'javascript:alert(1)'), /check/);
    await expectDenied(alice, (q) => create(q, 'ftp://example.com/x'), /check/);
  });

  test('lookups are capped at 30 an hour per person', async () => {
    for (let i = 0; i < 30; i++) await as(alice, (q) => q('select claim_link_lookup()'));
    await expectDenied(alice, (q) => q('select claim_link_lookup()'), /too_many_lookups/);
    await expectDenied(null, (q) => q('select claim_link_lookup()'), /permission denied|not_signed_in/);
  });

  test("a shop's photo is never sent to the catalogue, and replacing it clears the mark", async () => {
    const path = `${alice}/shop.jpg`;
    const [{ id }] = await as(alice, (q) =>
      q("select create_personal_product('Selin', 'Shop Photo Toner', 'skincare', 'owned', null, null, $1, 'https://glowmart.example/p/2', true) as id", [path]),
    );
    const [{ pp }] = await as(alice, (q) => q('select personal_product_id as pp from library_items where id = $1', [id]));
    await as(alice, (q) => q('select submit_personal_product($1)', [pp]));
    const [sub] = await admin.query('select image_path from catalog_submissions where personal_product_id = $1', [pp]).then((r) => r.rows);
    assert.equal(sub.image_path, null);

    await as(alice, (q) => q('update personal_products set image_path = $1 where id = $2', [`${alice}/mine.jpg`, pp]));
    const [{ image_from_shop }] = await admin.query('select image_from_shop from personal_products where id = $1', [pp]).then((r) => r.rows);
    assert.equal(image_from_shop, false);
  });

  test('nobody reads the lookup log directly', async () => {
    await expectDenied(alice, (q) => q('select * from link_lookups'), /permission denied/);
  });
});
