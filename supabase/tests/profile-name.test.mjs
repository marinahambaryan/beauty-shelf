import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin } from './helpers.mjs';

after(() => admin.end());

const signUp = async (meta) => {
  const email = `name-${Math.random().toString(36).slice(2)}@test.local`;
  const { rows } = await admin.query(
    'insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), $1, $2) returning id',
    [email, meta],
  );
  const p = await admin.query('select display_name from public.profiles where id = $1', [rows[0].id]);
  return p.rows[0].display_name;
};

describe('the sign-up name becomes the display name', () => {
  test('copied, trimmed', async () => {
    assert.equal(await signUp({ name: '  Ani  ' }), 'Ani');
  });
  test('no name, a blank name or no metadata leaves it empty', async () => {
    assert.equal(await signUp({}), null);
    assert.equal(await signUp({ name: '   ' }), null);
    assert.equal(await signUp(null), null);
  });
  test('cut to 60 characters, like the display_name check', async () => {
    assert.equal((await signUp({ name: 'x'.repeat(80) })).length, 60);
  });
  test('a name cut at a space keeps no space at the end (D104)', async () => {
    assert.equal(await signUp({ name: `${'x'.repeat(59)} and more` }), 'x'.repeat(59));
  });
});
