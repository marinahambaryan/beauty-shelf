import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser } from './helpers.mjs';

// Search finds a brand typed as one word.
let ana;
const tag = Math.random().toString(36).slice(2, 8);
const ids = [];
const names = async (query) => (await as(ana, (q) => q('select product_name from search_catalog($1)', [query]))).map((r) => r.product_name);

before(async () => {
  ana = await createUser('joined-ana');
  for (const [brand, product] of [
    [`Round Lab${tag}`, 'Birch Juice Cleanser'],
    [`Dr. Jart+ ${tag}`, 'Cicapair Cream'],
    [`Solo${tag}`, 'Lip Balm'],
  ]) {
    const { rows } = await admin.query('insert into brands (name) values ($1) returning id', [brand]);
    ids.push(rows[0].id);
    await admin.query("insert into products (brand_id, name, category) values ($1, $2, 'skincare')", [rows[0].id, product]);
  }
  await admin.query('update products set is_public = true where brand_id = any($1)', [ids]);
});
after(async () => {
  await admin.query('delete from products where brand_id = any($1)', [ids]);
  await admin.query('delete from brands where id = any($1)', [ids]);
  await admin.query('delete from auth.users where id = $1', [ana]);
  await admin.end();
});

describe('search joined brands', () => {
  test('a brand is found as one word, as two, and with the product', async () => {
    for (const q of [`roundlab${tag}`, `RoundLab${tag} cleanser`, `round lab${tag}`]) assert.deepEqual(await names(q), ['Birch Juice Cleanser'], q);
    for (const q of [`drjart${tag}`, `drjart ${tag}`, `dr. jart+ ${tag}`]) assert.deepEqual(await names(q), ['Cicapair Cream'], q);
  });
  test('the count is of the same products', async () => {
    const [{ n }] = await as(ana, (q) => q('select count_catalog($1) as n', [`roundlab${tag}`]));
    assert.equal(n, 1);
  });
  test('product names are not joined, and a one-word brand is not said twice', async () => {
    assert.deepEqual(await names(`${tag} lipbalm`), []);
    const { rows } = await admin.query('select search_text from products where brand_id = $1', [ids[2]]);
    assert.equal(rows[0].search_text.trim(), `solo${tag} lip balm`);
  });
});
