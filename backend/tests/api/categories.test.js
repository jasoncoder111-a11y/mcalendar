import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';

let app;
before(async () => { app = await startTestApp(); });
after(() => app.close());
beforeEach(async () => { await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE'); });

async function user(email) {
  await app.request('POST', '/api/v1/auth/signup', { body: { email, password: 's3cret-pass' } });
  return (await app.request('POST', '/api/v1/auth/login', { body: { email, password: 's3cret-pass' } })).body.accessToken;
}
const list = (token) => app.request('GET', '/api/v1/categories', { token });
const add = (token, name) => app.request('POST', '/api/v1/categories', { token, body: { name } });
const rename = (token, id, name) => app.request('PATCH', `/api/v1/categories/${id}`, { token, body: { name } });
const dbRows = async () => (await app.pool.query('SELECT owner_id, name FROM categories ORDER BY id')).rows;

test('FR-01-4 / FR-02-1 가입 직후 \'기본\'이 있고 추가한 카테고리가 목록에 나온다', async () => {
  const a = await user('a@x.com');
  assert.deepEqual((await list(a)).body, [{ id: 1, name: '기본', isDefault: true }]);
  const created = await add(a, '  업무 ');
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, { id: 2, name: '업무', isDefault: false });
  assert.deepEqual((await list(a)).body.map((c) => c.name), ['기본', '업무']);
});

test('FR-02-2 자신의 중복 이름은 409이고 DB가 그대로이며 다른 사용자의 같은 이름은 허용된다', async () => {
  const a = await user('a@x.com');
  const b = await user('b@x.com');
  await add(a, '업무');
  const before = await dbRows();
  for (const name of ['업무', '기본']) {
    const r = await add(a, name);
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'CATEGORY_NAME_DUPLICATE');
  }
  assert.deepEqual(await dbRows(), before);
  assert.equal((await add(b, '업무')).status, 201);
});

test('FR-02-2 동시에 같은 이름 두 요청 중 하나만 성공한다', async () => {
  const a = await user('a@x.com');
  const results = await Promise.all(Array.from({ length: 5 }, () => add(a, '동시')));
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  assert.equal(results.filter((r) => r.status === 409).length, 4);
  assert.equal((await dbRows()).filter((r) => r.name === '동시').length, 1);
});

test('FR-02-3 다른 사용자의 목록에 보이지 않는다', async () => {
  const a = await user('a@x.com');
  const b = await user('b@x.com');
  await add(a, '비밀카테고리');
  const r = await list(b);
  assert.deepEqual(r.body.map((c) => c.name), ['기본']);
  assert.ok(!r.text.includes('비밀카테고리'));
});

test('FR-03-1 이름 수정이 목록 응답에 반영된다. 같은 이름으로의 수정도 허용', async () => {
  const a = await user('a@x.com');
  const { id } = (await add(a, '업무')).body;
  const r = await rename(a, id, '회사');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { id, name: '회사', isDefault: false });
  assert.deepEqual((await list(a)).body.map((c) => c.name), ['기본', '회사']);
  assert.equal((await rename(a, id, '회사')).status, 200);
});

test('FR-03-3 \'기본\' 수정은 400으로 거부되고 DB가 그대로다', async () => {
  const a = await user('a@x.com');
  const before = await dbRows();
  const r = await rename(a, 1, '다른이름');
  assert.equal(r.status, 400);
  assert.equal(r.body.error.code, 'CATEGORY_DEFAULT_IMMUTABLE');
  assert.deepEqual(await dbRows(), before);
});

test('FR-02-2 수정 시 자신의 다른 카테고리와 같은 이름은 409다', async () => {
  const a = await user('a@x.com');
  await add(a, '업무');
  const { id } = (await add(a, '개인')).body;
  const r = await rename(a, id, '업무');
  assert.equal(r.status, 409);
  assert.equal(r.body.error.code, 'CATEGORY_NAME_DUPLICATE');
});

test('FR-01-3 비로그인 요청은 401이다', async () => {
  assert.equal((await list()).status, 401);
  assert.equal((await add(undefined, 'x')).status, 401);
  assert.equal((await rename(undefined, 1, 'x')).status, 401);
});

test('PR-25 다른 사용자의 카테고리 수정은 404이고 데이터가 그대로다', async () => {
  const a = await user('a@x.com');
  const b = await user('b@x.com');
  const { id } = (await add(a, '업무')).body;
  const before = await dbRows();
  const r = await rename(b, id, '탈취');
  assert.equal(r.status, 404);
  assert.equal(r.body.error.code, 'CATEGORY_NOT_FOUND');
  assert.ok(!r.text.includes('업무'));
  assert.deepEqual(await dbRows(), before);
  assert.equal((await rename(a, 999, 'x')).status, 404);
  assert.equal((await rename(a, 'abc', 'x')).status, 404);
});

test('FR-02 이름 형식 검증: 빈 값, 공백만, 31자 초과, 타입 오류는 400', async () => {
  const a = await user('a@x.com');
  const before = await dbRows();
  for (const body of [{}, { name: '' }, { name: '   ' }, { name: 'ㄱ'.repeat(31) }, { name: 5 }, [1]]) {
    assert.equal((await app.request('POST', '/api/v1/categories', { token: a, body })).status, 400, JSON.stringify(body));
  }
  assert.equal((await rename(a, 1, '')).status, 400);
  assert.equal((await add(a, 'ㄱ'.repeat(30))).status, 201);
  assert.equal((await dbRows()).length, before.length + 1);
});
