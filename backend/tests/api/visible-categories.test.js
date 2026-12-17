// BE-16 필터용 사용자·카테고리 목록 (VR-01~VR-03, FR-07의 4번, FR-15의 1번, SH-01, PR-11)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';
import { createApi } from '../helpers/api.js';

let app;
let api;
before(async () => { app = await startTestApp(); api = createApi(app); });
after(() => app.close());
beforeEach(async () => { await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE'); });

const visible = (u) => api.call('GET', '/api/v1/visible-categories', u);

test('FR-07-4 같은 이름의 카테고리가 소유자 id로 구분되어 나오고 자신이 첫 항목이다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const aWork = await api.category(a, '업무');
  const bWork = await api.category(b, '업무');
  await api.share(a, b, [bWork]);
  const r = await visible(a);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, [
    { owner: { id: a.id, email: 'a@x.com' }, isOwn: true, categories: [
      { id: await api.defaultCategoryId(a), name: '기본', isDefault: true }, { id: aWork, name: '업무', isDefault: false }] },
    { owner: { id: b.id, email: 'b@x.com' }, isOwn: false, categories: [{ id: bWork, name: '업무', isDefault: false }] },
  ]);
});

test('FR-15-1 승인되지 않은 카테고리의 이름이 응답 어디에도 없고 소유자에게는 요청자가 보이지 않는다(FR-15-4)', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const work = await api.category(b, '업무');
  await api.category(b, '비밀카테고리');
  await api.category(a, 'A전용');
  await api.share(a, b, [work]);
  const r = await visible(a);
  assert.ok(!r.text.includes('비밀카테고리'));
  assert.deepEqual(r.body[1].categories.map((c) => c.name), ['업무']);
  const owner = await visible(b);
  assert.equal(owner.body.length, 1);
  assert.deepEqual(owner.body[0].owner.id, b.id);
  assert.ok(!owner.text.includes('A전용') && !owner.text.includes('a@x.com'));
});

test('SH-01 공유가 종료되면 그 사용자가 목록에서 사라진다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const c = await api.user('c@x.com');
  const share = await api.share(a, b, [await api.defaultCategoryId(b)]);
  await api.share(a, c, [await api.defaultCategoryId(c)]);
  assert.deepEqual((await visible(a)).body.map((o) => o.owner.email), ['a@x.com', 'b@x.com', 'c@x.com']);
  assert.equal((await api.call('POST', `/api/v1/shares/${share.id}/cancel`, a)).status, 200);
  assert.deepEqual((await visible(a)).body.map((o) => o.owner.email), ['a@x.com', 'c@x.com']);
});

test('FR-01-3 비로그인 요청은 401이다', async () => {
  assert.equal((await visible(null)).status, 401);
});
