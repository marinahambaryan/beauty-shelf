import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser } from './helpers.mjs';

let owner;
let alice;

before(async () => {
  owner = await createUser('list-owner');
  alice = await createUser('list-alice');
  await admin.query('insert into public.admins (user_id) values ($1)', [owner]);
});
after(() => admin.end());

test('the review list says which products came from a shop link', async () => {
  const pp = await as(alice, async (q) => {
    await q(`select create_personal_product('Link Brand', 'From A Link', 'skincare', 'owned')`);
    return (await q(`select id from personal_products where name = 'From A Link'`))[0].id;
  });
  await as(alice, (q) => q('select submit_personal_product($1)', [pp]));
  await admin.query(`update catalog_submissions set source_url = 'https://shop.example/serum' where personal_product_id = $1`, [pp]);
  const [{ list }] = await as(owner, (q) => q(`select admin_list_submissions('pending') as list`));
  const row = list.rows.find((r) => r.name === 'From A Link');
  assert.equal(row.source_url, 'https://shop.example/serum');
});
