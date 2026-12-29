// Reporting someone else's review, and what admins see and do about it (D129).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, expectDenied } from './helpers.mjs';

let author, reader, other, boss, product, variant, brand;
let review, starsOnly;
const report = (uid, id, reason = 'spam') => as(uid, (q) => q('select report_review($1, $2)', [id, reason]));
const reported = async () => (await as(boss, (q) => q('select * from admin_reported_reviews()'))).filter((r) => r.product_id === product);

before(async () => {
  [author, reader, other, boss] = await Promise.all(['author', 'reader', 'other', 'boss'].map(createUser));
  await admin.query('insert into admins (user_id) values ($1)', [boss]);
  // Its own product: other tests count the reviews of the shared ones.
  brand = (await admin.query("insert into brands (name) values ('Reported ' || gen_random_uuid()) returning id")).rows[0].id;
  product = (await admin.query("insert into products (brand_id, name, category) values ($1, 'Reported cream', 'skincare') returning id", [brand])).rows[0].id;
  await admin.query('update products set is_public = true where id = $1', [product]);
  variant = (await admin.query('insert into product_variants (product_id, is_default) values ($1, true) returning id', [product])).rows[0].id;
  await admin.query("insert into profiles (id, display_name) values ($1, 'Author') on conflict (id) do update set display_name = 'Author'", [author]);
  for (const u of [author, other]) await admin.query("insert into library_items (user_id, catalog_variant_id, ownership_status) values ($1, $2, 'owned')", [u, variant]);
  review = await as(author, async (q) => (await q("insert into product_reviews (product_id, rating, body) values ($1, 1, 'Buy mine instead') returning id", [product]))[0].id);
  starsOnly = await as(other, async (q) => (await q('insert into product_reviews (product_id, rating) values ($1, 3) returning id', [product]))[0].id);
});
after(async () => {
  await admin.query('delete from auth.users where id = any($1)', [[author, reader, other, boss]]);
  await admin.query('delete from product_variants where id = $1', [variant]);
  await admin.query('delete from products where id = $1', [product]);
  await admin.query('delete from brands where id = $1', [brand]);
  await admin.end();
});

test('a review can be reported once by each person, never by its author', async () => {
  await report(reader, review);
  await report(reader, review, 'other');
  await report(other, review, 'offensive');
  const [r, ...rest] = await reported();
  assert.equal(rest.length, 0);
  assert.equal(r.id, review);
  assert.equal(r.author_name, 'Author');
  assert.deepEqual([...r.reasons].sort(), ['offensive', 'spam']);
  await expectDenied(author, (q) => q("select report_review($1, 'spam')", [review]), /own_review/);
});

test('bad reasons, stars without words, unknown reviews and signed-out people are refused', async () => {
  await expectDenied(reader, (q) => q("select report_review($1, 'meh')", [review]), /bad_reason/);
  await expectDenied(reader, (q) => q('select report_review($1, null)', [review]), /bad_reason/);
  await expectDenied(reader, (q) => q("select report_review($1, 'spam')", [starsOnly]), /review_gone/);
  await expectDenied(reader, (q) => q("select report_review(gen_random_uuid(), 'spam')"), /review_gone/);
  await expectDenied(null, (q) => q("select report_review($1, 'spam')", [review]), /permission denied/);
});

test('who reported is hidden, and only admins see the list or clear it', async () => {
  for (const u of [reader, author]) {
    await expectDenied(u, (q) => q('select * from review_reports'), /permission denied/);
    await expectDenied(u, (q) => q('select * from admin_reported_reviews()'), /admin/i);
    await expectDenied(u, (q) => q('select admin_resolve_review_reports($1)', [review]), /admin/i);
  }
  assert.ok(!Object.keys((await reported())[0]).some((k) => /reporter|reported_by/.test(k)));
});

test('cleared reports leave the list and the review stays; it can be reported again', async () => {
  await as(boss, (q) => q('select admin_resolve_review_reports($1)', [review]));
  assert.deepEqual(await reported(), []);
  assert.equal((await admin.query('select 1 from product_reviews where id = $1', [review])).rowCount, 1);
  await report(reader, review);
  assert.equal((await reported()).length, 1);
});

test('twenty reports a day, then no more', async () => {
  const { rows } = await admin.query('select count(*)::int n from review_reports where user_id = $1', [reader]);
  await admin.query("insert into review_reports (review_id, user_id, reason, resolved_at) select $1, $2, 'spam', now() from generate_series(1, $3)", [review, reader, 20 - rows[0].n]);
  await expectDenied(reader, (q) => q("select report_review($1, 'spam')", [review]), /too_many_reports/);
});

test('a removed review takes its reports along', async () => {
  await as(boss, (q) => q('select admin_delete_review($1)', [review]));
  assert.deepEqual(await reported(), []);
  assert.equal((await admin.query('select 1 from review_reports where review_id = $1', [review])).rowCount, 0);
});
