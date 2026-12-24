import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser } from './helpers.mjs';

// Search and brand matching without accents or apostrophes, in any alphabet.
let ana;
const tag = Math.random().toString(36).slice(2, 8);
const brands = {};
const names = async (query) => (await as(ana, (q) => q('select product_name from search_catalog($1)', [query]))).map((r) => r.product_name);

before(async () => {
  ana = await createUser('accents-ana');
  for (const [brand, product] of [
    [`L’Oréal ${tag}`, 'Crème Rénergie'],
    [`Bjørk ${tag}`, 'Balm'],
    [`라운드랩${tag}`, '자작나무 토너'],
  ]) {
    const { rows } = await admin.query('insert into brands (name) values ($1) returning id', [brand]);
    brands[brand] = rows[0].id;
    await admin.query("insert into products (brand_id, name, category, is_public) values ($1, $2, 'skincare', true)", [rows[0].id, product]);
  }
  // New products start private (D88); these stand for published ones.
  await admin.query('update products set is_public = true where brand_id = any($1)', [Object.values(brands)]);
});
after(async () => {
  await admin.query('delete from products where brand_id = any($1)', [Object.values(brands)]);
  await admin.query('delete from brands where id = any($1)', [Object.values(brands)]);
  await admin.query('delete from auth.users where id = $1', [ana]);
  await admin.end();
});

describe('match accents', () => {
  test('search finds a name typed with or without its accents and apostrophe', async () => {
    for (const q of [`loreal ${tag}`, `l'oreal ${tag}`, `L’Oréal ${tag}`, `l oreal ${tag} creme`, `${tag} RENERGIE`]) {
      assert.deepEqual(await names(q), ['Crème Rénergie'], q);
    }
    assert.deepEqual(await names(`bjork ${tag}`), ['Balm']);
    assert.deepEqual(await names(`${tag} 자작나무`), ['자작나무 토너']);
    assert.deepEqual(await names(`${tag} 100%`), []);
  });
  test('the count is of the same products', async () => {
    const [{ n }] = await as(ana, (q) => q('select count_catalog($1) as n', [`loreal ${tag}`]));
    assert.equal(n, 1);
  });
  test('a brand typed plainly joins the one that is there', async () => {
    for (const [typed, brand] of [[`Loreal ${tag}`, `L’Oréal ${tag}`], [`BJORK ${tag}`, `Bjørk ${tag}`], [`라운드랩 ${tag}`, `라운드랩${tag}`]]) {
      const { rows } = await admin.query('select match_brand($1) as id', [typed]);
      assert.equal(rows[0].id, brands[brand], typed);
    }
  });
});
