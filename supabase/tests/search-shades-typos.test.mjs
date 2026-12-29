// Search finds shades and every way to say sunscreen, and puts a misspelled word right (D129).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, expectDenied } from './helpers.mjs';

let ani;
let zara;
const ids = {};
const made = [];
const word = `qz${Math.random().toString(36).replace(/[^a-z]/g, '').slice(0, 6)}`;

async function product(key, brand, name, { category = 'skincare', shades = [], isPublic = true } = {}) {
  const b = await admin.query('insert into brands (name) values ($1) returning id', [`${brand} ${word}`]);
  const p = await admin.query('insert into products (brand_id, name, category) values ($1, $2, $3) returning id', [b.rows[0].id, name, category]);
  ids[key] = p.rows[0].id;
  made.push([ids[key], b.rows[0].id]);
  await admin.query('update products set is_public = $2 where id = $1', [ids[key], isPublic]);
  for (const [i, s] of shades.entries())
    await admin.query('insert into product_variants (product_id, shade_name, label, size_label, sort_order) values ($1, $2, $3, $4, $5)', [ids[key], s.shade ?? null, s.shade ?? s.size, s.size ?? null, i]);
}
const search = (q, uid = ani) => as(uid, async (sql) => (await sql('select product_id from search_catalog($1)', [`${q} ${word}`])).map((r) => r.product_id));
const count = (q) => as(ani, async (sql) => (await sql('select count_catalog($1) n', [`${q} ${word}`]))[0].n);
const correct = (q, uid = ani) => as(uid, async (sql) => (await sql('select correct_search($1) t', [q]))[0].t);
const only = async (q, ...keys) => {
  assert.deepEqual((await search(q)).sort(), keys.map((k) => ids[k]).sort(), q);
  assert.equal(await count(q), keys.length, `count of ${q}`);
};

before(async () => {
  [ani, zara] = [await createUser('ani'), await createUser('zara')];
  await product('blush', 'Rareish', 'Pinch Blush', { category: 'makeup', shades: [{ shade: 'Jóyful' }, { shade: 'Hopeful' }, { size: '7.5 ml' }] });
  await product('hopeCream', 'Zed', 'Hopeful Cream');
  await product('sunscreen', 'Purish', 'Soft Touch Sunscreen');
  await product('fluid', 'Rochish', 'Fluid SPF50+');
  await product('foundation', 'Maybish', 'Foundation SPF 30', { category: 'makeup' });
  await product('sunflower', 'Weledish', 'Sunflower Cream');
  await product('serum', 'Ordinarish', 'Niacinamidely Serum');
  await product('secret', 'Hiddenish', 'Xylotranquilly Balm', { isPublic: false });
});
after(async () => {
  for (const [p, b] of made) {
    await admin.query('delete from product_variants where product_id = $1', [p]);
    await admin.query('delete from products where id = $1', [p]);
    await admin.query('delete from brands where id = $1', [b]);
  }
  await admin.query('delete from auth.users where id = any($1)', [[ani, zara]]);
  await admin.end();
});

test('a shade finds its product, without its accents, after products with the word in their name', async () => {
  await only('joyful', 'blush');
  assert.deepEqual(await search('hopeful'), [ids.hopeCream, ids.blush]);
  await only('blush hopeful', 'blush');
  await only('7.5');
});

test('a shade added, renamed and removed is followed', async () => {
  const { rows } = await admin.query("insert into product_variants (product_id, shade_name, label, sort_order) values ($1, 'Grateful', 'Grateful', 9) returning id", [ids.blush]);
  await only('grateful', 'blush');
  await admin.query("update product_variants set shade_name = 'Blissful', label = 'Blissful' where id = $1", [rows[0].id]);
  await only('grateful');
  await only('blissful', 'blush');
  await admin.query('update product_variants set product_id = $2 where id = $1', [rows[0].id, ids.serum]);
  await only('blissful', 'serum');
  await admin.query('delete from product_variants where id = $1', [rows[0].id]);
  await only('blissful');
});

test('search_text, which the duplicate checks compare, has no shades in it', async () => {
  const { rows } = await admin.query('select search_text from products where id = $1', [ids.blush]);
  assert.doesNotMatch(rows[0].search_text, /joyful/);
});

test('every way to say sunscreen finds sunscreens and nothing else', async () => {
  for (const q of ['sun cream', 'Suncream', 'sun-cream', 'sunblock', 'sun screen', 'sunscreen']) await only(q, 'sunscreen', 'fluid');
  await only('sun cream soft', 'sunscreen');
  await only('sun', 'sunscreen', 'sunflower');
});

test('misspelled words are put right, others are left alone', async () => {
  assert.equal(await correct('niacinamidly'), 'niacinamidely');
  assert.equal(await correct('Ordinarsh  Niacinamidelly'), 'ordinarish niacinamidely');
  assert.equal(await correct('niacinamidely serum'), null);
  assert.equal(await correct('serum wqxzkjvb'), null);
  assert.equal(await correct('xq'), null);
  assert.equal(await correct(''), null);
  assert.equal(await correct('%_\\'), null);
});

test('a product only its owner sees is never given away by a correction', async () => {
  assert.equal(await correct('xylotranquily'), null);
  assert.deepEqual(await search('xylotranquilly', zara), []);
});

test('not signed in: no corrections', () => expectDenied(null, (q) => q("select correct_search('x')"), /permission denied/));
