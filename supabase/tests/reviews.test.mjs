import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, expectDenied } from './helpers.mjs';

// Test catalogue products (tests/fixtures/catalog.sql).
const LIPSTICK = 'a0000000-0000-4000-8000-000000000001';
const FOUNDATION = 'a0000000-0000-4000-8000-000000000003';
// A shade of each, to put in a library (only people who have a product can rate it, D100).
const LIPSTICK_SHADE = 'c0000000-0000-4000-8000-000000000101';
const LIPSTICK_OTHER_SHADE = 'c0000000-0000-4000-8000-000000000102';
const FOUNDATION_SHADE = 'c0000000-0000-4000-8000-000000000302';
const SERUM_SIZE = 'c0000000-0000-4000-8000-000000001001';

let alice;
let bob;
let carol;

const named = (uid, name) => as(uid, (q) => q('update profiles set display_name = $1 where id = auth.uid()', [name]));
const review = (uid, product, rating, body = null) =>
  as(uid, (q) => q('insert into product_reviews (product_id, rating, body) values ($1, $2, $3) returning *', [product, rating, body]))
    .then((r) => r[0]);
const have = (uid, variant, status = 'owned') =>
  as(uid, (q) => q('insert into library_items (catalog_variant_id, ownership_status) values ($1, $2) returning id', [variant, status]))
    .then((r) => r[0].id);
const page = (uid, product) => as(uid, (q) => q('select * from product_reviews_page($1)', [product]));
const summary = (uid, product) => as(uid, (q) => q('select * from product_rating_summary($1)', [product])).then((r) => r[0]);

before(async () => {
  alice = await createUser('rev-alice');
  bob = await createUser('rev-bob');
  carol = await createUser('rev-carol');
  for (const u of [alice, bob, carol]) await have(u, LIPSTICK_SHADE);
});
after(() => admin.end());

describe('public reviews', () => {
  test('stars need no name; a written review does, also when text is added later (D104)', async () => {
    const ida = await createUser('rev-ida');
    await have(ida, LIPSTICK_SHADE);
    const r = await review(ida, LIPSTICK, 4);
    assert.equal(r.body, null);
    await expectDenied(ida, (q) => q("update product_reviews set body = 'Lovely' where id = $1", [r.id]), /display_name_required/);
    await named(ida, 'Ida');
    await as(ida, (q) => q("update product_reviews set body = 'Lovely' where id = $1", [r.id]));
    await as(ida, (q) => q('delete from product_reviews where id = $1', [r.id]));
  });

  test('a written review needs a display name, and one review per person and product', async () => {
    await expectDenied(alice, (q) => q("insert into product_reviews (product_id, rating, body) values ($1, 5, 'Nice')", [LIPSTICK]),
      /display_name_required/);
    await named(alice, 'Alice');
    const r = await review(alice, LIPSTICK, 5, '  Lasts all day.  ');
    assert.equal(r.body, 'Lasts all day.', 'text is trimmed');
    await expectDenied(alice, (q) => q('insert into product_reviews (product_id, rating) values ($1, 4)', [LIPSTICK]),
      /product_reviews_one_per_person/);
  });

  test('everyone reads reviews with the name, never the author id or library', async () => {
    const rows = await page(bob, LIPSTICK);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].author_name, 'Alice');
    assert.equal(rows[0].is_mine, false);
    assert.deepEqual(Object.keys(rows[0]).sort(),
      ['author_name', 'body', 'created_at', 'id', 'is_mine', 'rating', 'updated_at']);
    const mine = await page(alice, LIPSTICK);
    assert.equal(mine[0].is_mine, true);
  });

  test('other people cannot read, change or delete your row in the table', async () => {
    const theirs = await as(bob, (q) => q('select * from product_reviews'));
    assert.equal(theirs.length, 0);
    const changed = await as(bob, (q) => q("update product_reviews set rating = 1 returning id"));
    assert.equal(changed.length, 0);
    const gone = await as(bob, (q) => q('delete from product_reviews returning id'));
    assert.equal(gone.length, 0);
    await expectDenied(bob, (q) =>
      q('insert into product_reviews (user_id, product_id, rating) values ($1, $2, 1)', [alice, FOUNDATION]),
      /permission denied/);
  });

  test('summary counts every rating; the list only shows written reviews', async () => {
    await named(bob, 'Bob');
    await named(carol, 'Carol');
    await review(bob, LIPSTICK, 4);
    await review(carol, LIPSTICK, 3, '   ');
    const s = await summary(carol, LIPSTICK);
    assert.equal(Number(s.average), 4);
    assert.equal(s.ratings, 3);
    assert.equal(s.reviews, 1);
    assert.deepEqual(s.histogram, [1, 1, 1, 0, 0]);
    assert.equal((await page(carol, LIPSTICK)).length, 1);
  });

  test('editing bumps the version; limits are enforced', async () => {
    const [before] = await as(alice, (q) => q('select id, version from product_reviews where product_id = $1', [LIPSTICK]));
    await as(alice, (q) => q("update product_reviews set rating = 4, body = 'Still great' where id = $1", [before.id]));
    const [row] = await as(alice, (q) => q('select rating, version from product_reviews where id = $1', [before.id]));
    assert.equal(row.rating, 4);
    assert.equal(row.version, before.version + 1);
    await expectDenied(alice, (q) => q('update product_reviews set rating = 6'), /check constraint/);
    await expectDenied(alice, (q) => q('update product_reviews set body = $1', ['x'.repeat(2001)]), /check constraint/);
    await expectDenied(alice, (q) => q('update product_reviews set user_id = $1', [bob]), /permission denied/);
  });

  test('anonymous visitors see nothing', async () => {
    await expectDenied(null, (q) => q('select * from product_reviews'), /permission denied/);
    await expectDenied(null, (q) => q('select * from product_rating_summary($1)', [LIPSTICK]), /permission denied/);
    await expectDenied(null, (q) => q('select * from product_reviews_page($1)', [LIPSTICK]), /permission denied/);
  });

  test('admins can list and remove reviews; others cannot', async () => {
    const mod = await createUser('rev-admin');
    await admin.query('insert into public.admins (user_id) values ($1)', [mod]);
    await expectDenied(bob, (q) => q('select * from admin_list_reviews()'), /not_admin|permission|admin/);
    const listed = await as(mod, (q) => q('select * from admin_list_reviews()'));
    const target = listed.find((r) => r.product_id === LIPSTICK && r.body !== null);
    assert.ok(target);
    // Who wrote it, how many they've posted, and whether they have it (D101).
    assert.equal(target.user_id, alice);
    assert.equal(target.author_name, 'Alice');
    assert.match(target.author_email, /^rev-alice-/);
    assert.equal(target.has_it, 'owned');
    assert.ok(target.author_ratings >= 1);
    const stars = listed.find((r) => r.product_id === LIPSTICK && r.body === null);
    assert.ok(stars, 'stars-only ratings are listed too');
    const bobs = await as(mod, (q) => q('select * from admin_list_reviews(50, 0, $1)', [bob]));
    assert.ok(bobs.length >= 1);
    assert.ok(bobs.every((r) => r.user_id === bob), 'narrowed to one person');
    await as(mod, (q) => q('select admin_delete_review($1)', [target.id]));
    assert.equal((await page(bob, LIPSTICK)).length, 0);
    const logged = await admin.query("select 1 from admin_activity where action = 'review.deleted' and target_id = $1", [target.id]);
    assert.equal(logged.rows.length, 1);
  });

  test('deleting an account removes its reviews', async () => {
    const dana = await createUser('rev-dana');
    await named(dana, 'Dana');
    await have(dana, FOUNDATION_SHADE, 'finished');
    await review(dana, FOUNDATION, 2, 'Too dark for me.');
    await admin.query('delete from auth.users where id = $1', [dana]);
    const s = await summary(bob, FOUNDATION);
    assert.equal(s.ratings, 0);
  });
});

describe('only people who have it can rate it (D100)', () => {
  test('Want, or nothing at all, is not enough; Have, Empties and archived are', async () => {
    const erin = await createUser('rev-erin');
    await named(erin, 'Erin');
    await expectDenied(erin, (q) => q('insert into product_reviews (product_id, rating) values ($1, 5)', [FOUNDATION]),
      /rate_what_you_have/);
    const item = await have(erin, FOUNDATION_SHADE, 'wishlist');
    await expectDenied(erin, (q) => q('insert into product_reviews (product_id, rating) values ($1, 5)', [FOUNDATION]),
      /rate_what_you_have/);
    await as(erin, (q) => q("update library_items set ownership_status = 'finished' where id = $1", [item]));
    await as(erin, (q) =>
      q("update library_items set archived_at = now(), archive_reason = 'didnt_suit' where id = $1", [item]));
    await review(erin, FOUNDATION, 2, 'Too orange on me.');
    assert.equal((await as(erin, (q) => q('select can_rate_product($1) as ok', [FOUNDATION])))[0].ok, true);
  });

  test('another shade counts, and so does your own product linked to the catalogue', async () => {
    const finn = await createUser('rev-finn');
    await named(finn, 'Finn');
    await have(finn, LIPSTICK_OTHER_SHADE);
    await review(finn, LIPSTICK, 4);
    const gus = await createUser('rev-gus');
    await named(gus, 'Gus');
    const [pp] = await as(gus, (q) =>
      q("insert into personal_products (brand_name, name, category) values ('Estée Lauder', 'Double Wear', 'makeup') returning id"));
    await as(gus, (q) => q("insert into library_items (personal_product_id, ownership_status) values ($1, 'owned')", [pp.id]));
    await admin.query('update personal_products set linked_variant_id = $1 where id = $2', [FOUNDATION_SHADE, pp.id]);
    await review(gus, FOUNDATION, 5);
  });

  test('your review stays editable after the product leaves your library', async () => {
    const hana = await createUser('rev-hana');
    await named(hana, 'Hana');
    const item = await have(hana, FOUNDATION_SHADE);
    const r = await review(hana, FOUNDATION, 3);
    await as(hana, (q) => q('delete from library_items where id = $1', [item]));
    await as(hana, (q) => q('update product_reviews set rating = 4 where id = $1', [r.id]));
    const [row] = await as(hana, (q) => q('select rating from product_reviews where id = $1', [r.id]));
    assert.equal(row.rating, 4);
    assert.equal((await as(hana, (q) => q('select can_rate_product($1) as ok', [FOUNDATION])))[0].ok, false);
    const mod = await createUser('rev-admin-2');
    await admin.query('insert into public.admins (user_id) values ($1)', [mod]);
    const [listed] = await as(mod, (q) => q('select has_it from admin_list_reviews(50, 0, $1)', [hana]));
    assert.equal(listed.has_it, null, 'no longer in their library');
  });

  test('anonymous visitors cannot ask', async () => {
    await expectDenied(null, (q) => q('select can_rate_product($1)', [FOUNDATION]), /permission denied/);
  });
});

describe('top rated', () => {
  const SERUM = 'a0000000-0000-4000-8000-000000000010';
  test('lists products with enough ratings, best first; anon sees nothing', async () => {
    const raters = [];
    for (const [i, stars] of [5, 5, 4].entries()) {
      const u = await createUser(`top-${i}`);
      await named(u, `Rater ${i}`);
      await have(u, SERUM_SIZE);
      await review(u, SERUM, stars);
      raters.push(u);
    }
    const top = await as(raters[0], (q) => q('select * from top_rated_products(5, 3)'));
    const serum = top.find((r) => r.product_id === SERUM);
    assert.ok(serum, 'three ratings is enough');
    assert.equal(Number(serum.average), 4.7);
    assert.equal(serum.ratings, 3);
    assert.deepEqual(Object.keys(serum).sort(),
      ['average', 'brand_name', 'category', 'image_url', 'product_id', 'product_name', 'ratings']);
    const stricter = await as(raters[0], (q) => q('select * from top_rated_products(5, 4)'));
    assert.equal(stricter.some((r) => r.product_id === SERUM), false);
    await expectDenied(null, (q) => q('select * from top_rated_products()'), /permission denied/);

    // Only from 4.0 up: many ratings don't make a disliked product a top one.
    const rate = async (...stars) => {
      for (const [i, n] of stars.entries()) await as(raters[i], (q) => q('update product_reviews set rating = $1 where product_id = $2 and user_id = auth.uid()', [n, SERUM]));
      return (await as(raters[0], (q) => q('select * from top_rated_products(20, 3)'))).find((r) => r.product_id === SERUM);
    };
    assert.equal(Number((await rate(4, 4, 4))?.average), 4, '4.0 is enough');
    assert.equal(await rate(4, 4, 3), undefined, '3.7 is not');
    assert.equal(await rate(1, 1, 1), undefined, '1.0 is not');
  });
});
