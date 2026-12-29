import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, as, createUser, expectDenied, FOUNDATION_HONEY, LIP_CINEMA_RED, LIP_ROSEWOOD } from './helpers.mjs';

let ani;
let bella;
let lip;
let base;
let red;
let theirs;

const photo = (uid, name) => ({ path: `${uid}/${name}.jpg`, width: 1200, height: 1600 });
const add = (uid, { day = '2026-12-20', time = '19:40', photos = [], products = [] }) =>
  as(uid, async (q) => (await q('select add_journal_entry($1, $2, $3, $4) as id', [day, time, JSON.stringify(photos), products]))[0].id);
const productsOf = (uid, id) => as(uid, (q) => q('select * from journal_products where entry_id = $1 order by sort_order', [id]));
const own = async (uid, variant) => (await as(uid, (q) => q('select * from add_variant_to_library($1, $2)', [variant, 'owned'])))[0].library_item_id;

before(async () => {
  ani = await createUser('journal-ani');
  bella = await createUser('journal-bella');
  lip = await own(ani, LIP_ROSEWOOD);
  base = await own(ani, FOUNDATION_HONEY);
  red = await own(ani, LIP_CINEMA_RED);
  theirs = await own(bella, LIP_ROSEWOOD);
});
after(() => admin.end());

describe('an entry', () => {
  test('keeps its day, time, photos and products in order; several a day are fine', async () => {
    const id = await add(ani, { photos: [photo(ani, 'a1'), photo(ani, 'a2')], products: [base, lip, base] });
    await add(ani, { time: '09:10', products: [lip] });
    const [row] = await as(ani, (q) => q('select day::text, at_time::text, note from journal_entries where id = $1', [id]));
    assert.deepEqual(row, { day: '2026-12-20', at_time: '19:40:00', note: null });
    assert.deepEqual((await productsOf(ani, id)).map((p) => p.library_item_id), [base, lip]);
    const media = await as(ani, (q) => q('select path, kind from journal_media where entry_id = $1 order by sort_order', [id]));
    assert.deepEqual(media, [{ path: `${ani}/a1.jpg`, kind: 'photo' }, { path: `${ani}/a2.jpg`, kind: 'photo' }]);
    assert.equal((await as(ani, (q) => q("select id from journal_entries where day = '2026-12-20'"))).length, 2);
  });
  test('needs a photo or a product, and never loses the last of them', async () => {
    await expectDenied(ani, (q) => q("select add_journal_entry('2026-12-20', '10:00', '[]', '{}')"), /journal_entry_empty/);
    const id = await add(ani, { photos: [photo(ani, 'only')] });
    const [m] = await as(ani, (q) => q('select id from journal_media where entry_id = $1', [id]));
    await expectDenied(ani, (q) => q('select remove_journal_photo($1, $2)', [id, m.id]), /journal_entry_empty/);
    await as(ani, (q) => q('select set_journal_products($1, $2)', [id, [lip]]));
    await as(ani, (q) => q('select remove_journal_photo($1, $2)', [id, m.id]));
    await expectDenied(ani, (q) => q('select set_journal_products($1, $2)', [id, []]), /journal_entry_empty/);
  });
  test('holds 10 photos, also when they come later', async () => {
    const ten = Array.from({ length: 10 }, (_, i) => photo(ani, `t${i}`));
    const id = await add(ani, { photos: ten });
    await expectDenied(ani, (q) => q('select add_journal_photos($1, $2)', [id, JSON.stringify([photo(ani, 't10')])]), /journal_too_many_photos/);
    await expectDenied(ani, (q) => q("select add_journal_entry('2026-12-20', '10:00', $1, '{}')", [JSON.stringify([...ten, photo(ani, 'x')])]), /duplicate|too_many/);
  });
  test('past days are fine, coming days are not', async () => {
    await add(ani, { day: '2020-02-29', products: [lip] });
    await expectDenied(ani, (q) => q("select add_journal_entry((now() + interval '3 days')::date, '10:00', '[]', $1)", [[lip]]), /journal_future_day/);
  });
  test('the note is changed on its own; the day is not', async () => {
    const id = await add(ani, { products: [lip] });
    await as(ani, (q) => q("update journal_entries set note = 'dinner with friends' where id = $1", [id]));
    await expectDenied(ani, (q) => q("update journal_entries set note = '' where id = $1", [id]), /check/);
    await expectDenied(ani, (q) => q("update journal_entries set day = '2026-01-01' where id = $1", [id]), /permission denied/);
  });
});

describe('videos', () => {
  const video = (uid, name, ms = 12_000) => ({ ...photo(uid, name), path: `${uid}/${name}.mp4`, kind: 'video', duration_ms: ms });
  test('stand between the photos and count with them', async () => {
    const id = await add(ani, { photos: [photo(ani, 'v1'), video(ani, 'v2'), photo(ani, 'v3')] });
    const media = await as(ani, (q) => q('select kind, duration_ms from journal_media where entry_id = $1 order by sort_order', [id]));
    assert.deepEqual(media, [{ kind: 'photo', duration_ms: null }, { kind: 'video', duration_ms: 12_000 }, { kind: 'photo', duration_ms: null }]);
    const more = Array.from({ length: 8 }, (_, i) => video(ani, `w${i}`));
    await expectDenied(ani, (q) => q('select add_journal_photos($1, $2)', [id, JSON.stringify(more)]), /journal_too_many_photos/);
  });
  test('are 15 seconds at most, and say how long they are', async () => {
    const save = (v) => expectDenied(ani, (q) => q("select add_journal_entry('2026-12-20', '10:00', $1, '{}')", [JSON.stringify([v])]), /journal_media_duration/);
    await save(video(ani, 'long', 15_001));
    await save(video(ani, 'none', null));
    await save({ ...photo(ani, 'p'), duration_ms: 10 });
    await add(ani, { photos: [video(ani, 'exactly', 15_000)] });
  });
});

describe('pins', () => {
  const pin = (uid, product, media, x = 0.25, y = 0.5) => as(uid, (q) => q('select set_journal_pin($1, $2, $3, $4)', [product, media, x, y]));
  const pinsOf = (id) => as(ani, (q) => q('select product_id, media_id, x, y from journal_pins where entry_id = $1', [id]));
  const mediaOf = async (id) => (await as(ani, (q) => q('select id from journal_media where entry_id = $1 order by sort_order', [id]))).map((m) => m.id);
  let n = 0;
  const entry = async (products = [lip, base]) => {
    n += 1;
    const id = await add(ani, { photos: [photo(ani, `pin${n}a`), photo(ani, `pin${n}b`), { ...photo(ani, `pin${n}v`), kind: 'video', duration_ms: 5000 }], products });
    return { id, media: await mediaOf(id), products: (await productsOf(ani, id)).map((p) => p.id) };
  };
  test('one for each product: putting it again moves it, also to another photo', async () => {
    const e = await entry();
    await pin(ani, e.products[0], e.media[0]);
    await pin(ani, e.products[0], e.media[1], 0.75, 1);
    assert.deepEqual(await pinsOf(e.id), [{ product_id: e.products[0], media_id: e.media[1], x: 0.75, y: 1 }]);
    await as(ani, (q) => q('delete from journal_pins where product_id = $1', [e.products[0]]));
    assert.deepEqual(await pinsOf(e.id), []);
    assert.equal((await productsOf(ani, e.id)).length, 2);
  });
  test('go with their photo, or with their product, and nothing else does', async () => {
    const e = await entry();
    await pin(ani, e.products[0], e.media[0]);
    await pin(ani, e.products[1], e.media[1]);
    await as(ani, (q) => q('select remove_journal_photo($1, $2)', [e.id, e.media[0]]));
    assert.deepEqual((await pinsOf(e.id)).map((p) => p.product_id), [e.products[1]]);
    await as(ani, (q) => q('select set_journal_products($1, $2)', [e.id, [lip, red]]));
    assert.deepEqual(await pinsOf(e.id), []);
    assert.equal((await productsOf(ani, e.id)).length, 2);
  });
  test('stay when other products change', async () => {
    const e = await entry();
    await pin(ani, e.products[0], e.media[0]);
    await as(ani, (q) => q('select set_journal_products($1, $2)', [e.id, [red, lip]]));
    assert.equal((await pinsOf(e.id)).length, 1);
  });
  test('not on a video, outside the photo or in another entry', async () => {
    const e = await entry();
    const other = await entry();
    const denied = (media, x, y, why) => expectDenied(ani, (q) => q('select set_journal_pin($1, $2, $3, $4)', [e.products[0], media, x, y]), why);
    await denied(e.media[2], 0.5, 0.5, /journal_pin_gone/);
    await denied(other.media[0], 0.5, 0.5, /journal_pin_gone/);
    await denied(e.media[0], 1.2, 0.5, /check/);
    await denied(e.media[0], 0.5, -0.1, /check/);
  });
  test('are private', async () => {
    const e = await entry();
    await pin(ani, e.products[0], e.media[0]);
    assert.deepEqual(await as(bella, (q) => q('select * from journal_pins')), []);
    await as(bella, (q) => q('delete from journal_pins where product_id = $1', [e.products[0]]));
    await expectDenied(bella, (q) => q('select set_journal_pin($1, $2, 0.5, 0.5)', [e.products[0], e.media[0]]), /journal_pin_gone/);
    await expectDenied(null, (q) => q('select set_journal_pin($1, $2, 0.5, 0.5)', [e.products[0], e.media[0]]), /permission denied/);
    await expectDenied(ani, (q) => q('update journal_pins set x = 0'), /permission denied/);
    assert.equal((await pinsOf(e.id)).length, 1);
  });
  test('making two products one keeps the pin', async () => {
    const e = await entry([lip, red]);
    await pin(ani, e.products[1], e.media[0], 0.1, 0.2);
    await as(ani, async (q) => {
      await q('select move_journal_product($1, $2)', [red, lip]);
      const [kept] = await q('select product_id, x from journal_pins where entry_id = $1', [e.id]);
      assert.equal(kept.product_id, e.products[0]);
      assert.ok(Math.abs(kept.x - 0.1) < 0.001);
    });
  });
});

describe('private', () => {
  test('nobody else can see, change, delete or add to an entry', async () => {
    const id = await add(ani, { photos: [photo(ani, 'p1')], products: [lip] });
    const [m] = await as(ani, (q) => q('select id from journal_media where entry_id = $1', [id]));
    for (const t of ['journal_entries', 'journal_media', 'journal_products']) {
      assert.deepEqual(await as(bella, (q) => q(`select * from ${t}`)), [], t);
      await expectDenied(null, (q) => q(`select * from ${t}`), /permission denied/);
    }
    await as(bella, (q) => q('delete from journal_entries where id = $1', [id]));
    await as(bella, (q) => q("update journal_entries set note = 'hi' where id = $1", [id]));
    assert.equal((await as(ani, (q) => q('select note from journal_entries where id = $1', [id])))[0].note, null);
    await expectDenied(bella, (q) => q('select set_journal_products($1, $2)', [id, [theirs]]), /journal_entry_gone/);
    await expectDenied(bella, (q) => q('select add_journal_photos($1, $2)', [id, JSON.stringify([photo(bella, 'b')])]), /journal_entry_gone/);
    await expectDenied(bella, (q) => q('select remove_journal_photo($1, $2)', [id, m.id]), /journal_entry_gone/);
    await expectDenied(null, (q) => q("select add_journal_entry('2026-12-20', '10:00', '[]', '{}')"), /permission denied/);
  });
  test("someone else's product or folder can't be put in an entry", async () => {
    await expectDenied(ani, (q) => q("select add_journal_entry('2026-12-20', '10:00', '[]', $1)", [[theirs]]), /library item not found/);
    await expectDenied(ani, (q) => q("select add_journal_entry('2026-12-20', '10:00', $1, '{}')", [JSON.stringify([photo(bella, 'x')])]), /journal_media_in_own_folder/);
    await expectDenied(ani, (q) => q('select move_journal_product($1, $2)', [lip, theirs]), /library item not found/);
  });
  test('the inner functions and tables are closed', async () => {
    const id = await add(ani, { products: [lip] });
    await expectDenied(bella, (q) => q('select journal_put_products($1, $2, $3)', [id, ani, []]), /permission denied/);
    await expectDenied(bella, (q) => q("select journal_put_photos($1, $2, '[]')", [id, ani]), /permission denied/);
    await expectDenied(ani, (q) => q('insert into journal_products (entry_id, user_id, library_item_id, sort_order) values ($1, $2, $3, 0)', [id, ani, red]), /permission denied/);
    await expectDenied(ani, (q) => q("insert into journal_entries (day, at_time) values ('2030-01-01', '10:00')"), /permission denied/);
  });
  test('photo files: only in your own folder', async () => {
    const [b] = (await admin.query("select public, file_size_limit::int as size from storage.buckets where id = 'journal'")).rows;
    assert.deepEqual(b, { public: false, size: 52428800 });
    await as(ani, (q) => q("insert into storage.objects (bucket_id, name) values ('journal', $1)", [`${ani}/f.jpg`]));
    assert.deepEqual(await as(bella, (q) => q("select name from storage.objects where bucket_id = 'journal'")), []);
    await expectDenied(bella, (q) => q("insert into storage.objects (bucket_id, name) values ('journal', $1)", [`${ani}/g.jpg`]), /row-level security/);
  });
});

describe('products and entries go their own ways', () => {
  test('deleting an entry lists its files to delete and leaves the library alone', async () => {
    const id = await add(ani, { photos: [photo(ani, 'd1'), photo(ani, 'd2')], products: [lip, base] });
    const before = (await as(ani, (q) => q('select id, version, updated_at from library_items order by id')));
    await as(ani, (q) => q('delete from journal_entries where id = $1', [id]));
    assert.deepEqual(await as(ani, (q) => q('select id, version, updated_at from library_items order by id')), before);
    const files = await as(ani, (q) => q('select path from journal_files_to_delete where path = any($1) order by path', [[`${ani}/d1.jpg`, `${ani}/d2.jpg`]]));
    assert.equal(files.length, 2);
    assert.deepEqual(await as(bella, (q) => q('select * from journal_files_to_delete')), []);
    await as(ani, (q) => q('delete from journal_files_to_delete'));
  });
  test('used up and archived products stay', async () => {
    const id = await add(ani, { products: [lip, base] });
    await as(ani, (q) => q("update library_items set ownership_status = 'finished' where id = $1", [lip]));
    await as(ani, (q) => q('update library_items set archived_at = now() where id = $1', [base]));
    assert.deepEqual((await productsOf(ani, id)).map((p) => p.library_item_id), [lip, base]);
  });
  test('a product removed from the library leaves its name, and choosing products keeps it', async () => {
    const id = await add(ani, { products: [red] });
    await as(ani, (q) => q('delete from library_items where id = $1', [red]));
    const [p] = await productsOf(ani, id);
    assert.equal(p.library_item_id, null);
    assert.ok(p.kept_name && p.kept_brand);
    assert.equal(p.kept_category, 'makeup');
    await as(ani, (q) => q('select set_journal_products($1, $2)', [id, [lip]]));
    assert.equal((await productsOf(ani, id)).length, 2);
  });
  test('an own product removed keeps the name typed for it', async () => {
    const [{ id: item }] = await as(ani, (q) =>
      q("select create_personal_product(p_brand_name => 'Mine', p_name => 'Rose Balm', p_category => 'skincare', p_status => 'owned') as id"));
    const id = await add(ani, { products: [item] });
    await as(ani, (q) => q('delete from library_items where id = $1', [item]));
    const [p] = await productsOf(ani, id);
    assert.deepEqual([p.kept_brand, p.kept_name, p.kept_category], ['Mine', 'Rose Balm', 'skincare']);
  });
  test('"Make it one" moves the days, once each', async () => {
    const [{ id: twin }] = await as(ani, (q) =>
      q("select create_personal_product(p_brand_name => 'Mine', p_name => 'Twin', p_category => 'makeup', p_status => 'owned') as id"));
    const both = await add(ani, { products: [twin, lip] });
    const one = await add(ani, { products: [twin] });
    await as(ani, (q) => q('select move_journal_product($1, $2)', [twin, lip]));
    assert.deepEqual((await productsOf(ani, both)).map((p) => p.library_item_id), [lip]);
    assert.deepEqual((await productsOf(ani, one)).map((p) => p.library_item_id), [lip]);
  });
  test('all of it goes with the account', async () => {
    const uid = await createUser('journal-leaves');
    const item = await own(uid, LIP_ROSEWOOD);
    await add(uid, { photos: [photo(uid, 'z')], products: [item] });
    await admin.query('delete from auth.users where id = $1', [uid]);
    for (const t of ['journal_entries', 'journal_media', 'journal_products', 'journal_pins', 'journal_files_to_delete']) {
      assert.equal((await admin.query(`select 1 from ${t} where user_id = $1`, [uid])).rowCount, 0, t);
    }
  });
});
