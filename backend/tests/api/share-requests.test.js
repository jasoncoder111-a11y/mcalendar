// BE-20 공유 요청 보내기·철회·목록, BE-21 승인·거절 (FR-13, FR-14, BR-10, BR-11, Q-05, Q-06, Q-10, Q-13, Q-18, Q-19)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';
import { createApi, snapshotTables } from '../helpers/api.js';

let app;
let api;
before(async () => { app = await startTestApp(); api = createApi(app); });
after(() => app.close());
beforeEach(async () => { await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE'); app.logger.lines.length = 0; });

const send = (u, ownerEmail, reason = '일정 확인이 필요합니다') => api.call('POST', '/api/v1/share-requests', u, { ownerEmail, reason });
const requests = (u, role) => api.call('GET', `/api/v1/share-requests?role=${role}`, u);
const act = (u, id, verb, body) => api.call('POST', `/api/v1/share-requests/${id}/${verb}`, u, body);
const count = async (table) => (await app.pool.query(`SELECT count(*)::int n FROM ${table}`)).rows[0].n;

// ---------------------------------------------------------------- BE-20
test('FR-13-1 정확한 이메일과 이유로 요청하면 상대의 받은 요청에 나온다(SC-12-2)', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const r = await send(a, ' B@X.com ', '  일정 확인이 필요합니다 '); // Q-18 정규화
  assert.equal(r.status, 201);
  assert.deepEqual({ ...r.body, createdAt: undefined }, {
    id: r.body.id, requester: { id: a.id, email: 'a@x.com' }, owner: { id: b.id, email: 'b@x.com' },
    reason: '일정 확인이 필요합니다', status: 'pending', createdAt: undefined,
  });
  assert.ok(!Number.isNaN(Date.parse(r.body.createdAt)));
  const received = await requests(b, 'received');
  assert.deepEqual(received.body.map((x) => [x.id, x.requester.email, x.reason]), [[r.body.id, 'a@x.com', '일정 확인이 필요합니다']]);
  assert.deepEqual((await requests(a, 'sent')).body.map((x) => x.status), ['pending']);
  assert.deepEqual((await requests(a, 'received')).body, []);
});

test('FR-13-1 부분 이메일(b@)은 400이고 요청이 만들어지지 않는다(Q-10)', async () => {
  const a = await api.user('a@x.com');
  await api.user('b@x.com');
  for (const email of ['b@', 'b', '@x.com', 'b@x']) {
    const r = await send(a, email);
    assert.deepEqual([r.status, r.body.error.code], [400, 'REQUEST_VALIDATION_FAILED'], email);
  }
  assert.equal(await count('share_requests'), 0);
});

test('FR-13-2 이유 200자는 허용되고 빈 값·공백만·201자는 400 SHARE_REQUEST_REASON_INVALID이다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  for (const reason of ['', '   ', '가'.repeat(201)]) {
    const r = await send(a, b.email, reason);
    assert.deepEqual([r.status, r.body.error.code], [400, 'SHARE_REQUEST_REASON_INVALID'], String(reason.length));
  }
  const missing = await api.call('POST', '/api/v1/share-requests', a, { ownerEmail: b.email }); // 이유 생략
  assert.deepEqual([missing.status, missing.body.error.code], [400, 'SHARE_REQUEST_REASON_INVALID']);
  assert.equal((await send(a, b.email, 123)).status, 400);
  assert.equal(await count('share_requests'), 0);
  const ok = await send(a, b.email, '가'.repeat(200));
  assert.equal(ok.status, 201);
  assert.equal([...ok.body.reason].length, 200);
});

test('FR-13-3 없는 이메일은 404, 자신에게 보내는 요청은 400이고 요청이 만들어지지 않는다(Q-19)', async () => {
  const a = await api.user('a@x.com');
  const none = await send(a, 'nobody@x.com');
  assert.deepEqual([none.status, none.body.error.code], [404, 'SHARE_REQUEST_OWNER_NOT_FOUND']);
  const self = await send(a, 'A@x.com');
  assert.deepEqual([self.status, self.body.error.code], [400, 'SHARE_REQUEST_SELF']);
  assert.equal(await count('share_requests'), 0);
});

test('FR-13-4 대기 중인 요청이나 공유 중인 상대에게는 409이고 DB가 그대로다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const c = await api.user('c@x.com');
  assert.equal((await send(a, b.email)).status, 201);
  await api.share(a, c, [await api.defaultCategoryId(c)]);
  const before = await snapshotTables(app.pool);
  const pending = await send(a, b.email);
  assert.deepEqual([pending.status, pending.body.error.code], [409, 'SHARE_REQUEST_ALREADY_PENDING']);
  const active = await send(a, c.email);
  assert.deepEqual([active.status, active.body.error.code], [409, 'SHARE_ALREADY_ACTIVE']);
  assert.equal(await snapshotTables(app.pool), before);
  assert.equal((await send(b, a.email)).status, 201); // 반대 방향은 별개 (단방향)
});

test('FR-13-4 같은 상대에게 동시에 두 요청을 보내면 하나만 성공한다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const results = await Promise.all([send(a, b.email), send(a, b.email), send(a, b.email)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409]);
  assert.equal(await count('share_requests'), 1);
});

test('FR-13-5 거절된 뒤에는 다시 요청할 수 있다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const first = await send(a, b.email);
  assert.equal((await act(b, first.body.id, 'reject')).status, 200);
  const again = await send(a, b.email);
  assert.equal(again.status, 201);
  assert.deepEqual((await requests(a, 'sent')).body.map((x) => x.status), ['pending', 'rejected']); // 최근 먼저
});

test('FR-13-6 요청자가 철회하면 받은 요청에서 사라지고 다시 요청할 수 있다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const r = await send(a, b.email);
  const w = await act(a, r.body.id, 'withdraw');
  assert.deepEqual([w.status, w.body.status], [200, 'withdrawn']);
  assert.deepEqual((await requests(b, 'received')).body, []);
  assert.deepEqual((await requests(a, 'sent')).body.map((x) => x.status), ['withdrawn']);
  assert.equal((await send(a, b.email)).status, 201);
});

test('FR-13-6 요청자가 아닌 사용자의 철회는 거부되고(소유자 403, 제3자 404) 처리된 요청의 철회는 409다(PR-25)', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const c = await api.user('c@x.com');
  const r = await send(a, b.email);
  const before = await snapshotTables(app.pool);
  const byOwner = await act(b, r.body.id, 'withdraw');
  assert.deepEqual([byOwner.status, byOwner.body.error.code], [403, 'SHARE_REQUEST_FORBIDDEN']);
  const byThird = await act(c, r.body.id, 'withdraw');
  assert.deepEqual([byThird.status, byThird.body.error.code], [404, 'SHARE_REQUEST_NOT_FOUND']);
  assert.ok(!byThird.text.includes('일정 확인'));
  assert.equal((await act(null, r.body.id, 'withdraw')).status, 401);
  assert.equal((await act(a, 99999, 'withdraw')).status, 404);
  assert.equal((await act(a, 'abc', 'withdraw')).status, 404);
  assert.equal(await snapshotTables(app.pool), before);
  await act(a, r.body.id, 'withdraw');
  const again = await act(a, r.body.id, 'withdraw');
  assert.deepEqual([again.status, again.body.error.code], [409, 'SHARE_REQUEST_ALREADY_PROCESSED']);
});

test('FR-13 목록의 role이 없거나 틀리면 400, 비로그인은 401, 요청 생성도 비로그인 401', async () => {
  const a = await api.user('a@x.com');
  for (const q of ['', '?role=all', '?role=sent&role=received']) {
    assert.equal((await api.call('GET', `/api/v1/share-requests${q}`, a)).status, 400, q);
  }
  assert.equal((await requests(null, 'sent')).status, 401);
  assert.equal((await send(null, 'b@x.com')).status, 401);
});

test('PR-33 요청 로그에 이유 메시지와 원문 이메일이 없다', async () => {
  const a = await api.user('a@x.com');
  await api.user('bob@x.com');
  await send(a, 'bob@x.com', '로그 금지 이유');
  await send(a, 'bob@x.com', '로그 금지 이유');
  const logs = JSON.stringify(app.logger.lines);
  assert.ok(!logs.includes('로그 금지 이유'));
  assert.ok(!logs.includes('bob@x.com'));
  assert.ok(app.logger.lines.some((l) => l.message === 'share_request.created'));
  assert.ok(app.logger.lines.some((l) => l.message === 'share_request.create.rejected' && l.code === 'SHARE_REQUEST_ALREADY_PENDING' && l.ownerEmail === 'b***@x.com'));
});

// ---------------------------------------------------------------- BE-21
test('FR-14-1 \'기본\'을 포함해 하나 이상 선택해 승인하면 공유가 생긴다(SC-13 승인)', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const def = await api.defaultCategoryId(b);
  const work = await api.category(b, '업무');
  await api.category(b, '개인');
  const r = await send(a, b.email);
  const ok = await act(b, r.body.id, 'approve', { categoryIds: [work, def, work] });
  assert.equal(ok.status, 201);
  assert.deepEqual({ ...ok.body, id: 0, createdAt: 0 }, {
    id: 0, shareRequestId: r.body.id, requester: { id: a.id, email: 'a@x.com' }, owner: { id: b.id, email: 'b@x.com' },
    status: 'active', createdAt: 0,
    categories: [{ id: def, name: '기본', isDefault: true }, { id: work, name: '업무', isDefault: false }],
  });
  assert.deepEqual((await requests(a, 'sent')).body.map((x) => x.status), ['approved']);
  assert.deepEqual((await requests(b, 'received')).body, []);
  assert.equal(await count('shared_categories'), 2);
  const visible = (await api.call('GET', '/api/v1/visible-categories', a)).body;
  assert.deepEqual(visible[1].categories.map((c) => c.name), ['기본', '업무']); // FR-15-1 '개인' 없음
});

test('FR-14-1 카테고리 0개는 400 SHARE_CATEGORY_REQUIRED, 다른 사용자의 카테고리는 400 SHARE_CATEGORY_INVALID이고 DB가 그대로다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const aWork = await api.category(a, '업무');
  const bWork = await api.category(b, '업무');
  const r = await send(a, b.email);
  const before = await snapshotTables(app.pool);
  const none = await act(b, r.body.id, 'approve', { categoryIds: [] });
  assert.deepEqual([none.status, none.body.error.code], [400, 'SHARE_CATEGORY_REQUIRED']);
  for (const ids of [[aWork], [bWork, aWork], [bWork, 99999]]) {
    const bad = await act(b, r.body.id, 'approve', { categoryIds: ids });
    assert.deepEqual([bad.status, bad.body.error.code], [400, 'SHARE_CATEGORY_INVALID'], JSON.stringify(ids));
  }
  for (const body of [{}, { categoryIds: 'x' }, { categoryIds: [0] }, { categoryIds: ['1'] }, undefined]) {
    const bad = await act(b, r.body.id, 'approve', body);
    assert.deepEqual([bad.status, bad.body.error.code], [400, 'REQUEST_VALIDATION_FAILED'], JSON.stringify(body));
  }
  assert.equal(await snapshotTables(app.pool), before);
});

test('FR-14-3 거절하면 공유가 생기지 않고 요청자의 보낸 요청에서 거절됨을 확인한다(SC-13 거절)', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const r = await send(a, b.email);
  const rej = await act(b, r.body.id, 'reject');
  assert.deepEqual([rej.status, rej.body.status, rej.body.id], [200, 'rejected', r.body.id]);
  assert.equal(await count('shares'), 0);
  assert.deepEqual((await requests(a, 'sent')).body.map((x) => [x.id, x.status]), [[r.body.id, 'rejected']]);
  assert.deepEqual((await requests(b, 'received')).body, []);
});

test('FR-14-4 요청을 받은 소유자가 아닌 사용자의 승인·거절은 거부되고(제3자 404, 요청자 403) DB가 그대로다(SC-17-6)', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const c = await api.user('c@x.com');
  const cDef = await api.defaultCategoryId(c);
  const aDef = await api.defaultCategoryId(a);
  const r = await send(a, b.email);
  const before = await snapshotTables(app.pool);
  for (const [u, verb, body, status, code] of [
    [c, 'approve', { categoryIds: [cDef] }, 404, 'SHARE_REQUEST_NOT_FOUND'],
    [c, 'reject', undefined, 404, 'SHARE_REQUEST_NOT_FOUND'],
    [a, 'approve', { categoryIds: [aDef] }, 403, 'SHARE_REQUEST_FORBIDDEN'],
    [a, 'reject', undefined, 403, 'SHARE_REQUEST_FORBIDDEN'],
    [null, 'approve', { categoryIds: [aDef] }, 401, 'AUTH_UNAUTHENTICATED'],
    [null, 'reject', undefined, 401, 'AUTH_UNAUTHENTICATED'],
  ]) {
    const res = await act(u, r.body.id, verb, body);
    assert.deepEqual([res.status, res.body.error.code], [status, code], `${u?.email} ${verb}`);
    assert.ok(!res.text.includes('일정 확인이 필요합니다'));
  }
  assert.equal(await snapshotTables(app.pool), before);
});

test('FR-14-4 이미 처리(승인, 거절, 철회)된 요청의 재처리는 409이고 DB가 그대로다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const c = await api.user('c@x.com');
  const d = await api.user('d@x.com');
  const def = await api.defaultCategoryId(b);
  const approved = await send(a, b.email);
  await act(b, approved.body.id, 'approve', { categoryIds: [def] });
  const rejected = await send(c, b.email);
  await act(b, rejected.body.id, 'reject');
  const withdrawn = await send(d, b.email);
  await act(d, withdrawn.body.id, 'withdraw');
  const before = await snapshotTables(app.pool);
  for (const id of [approved.body.id, rejected.body.id, withdrawn.body.id]) {
    for (const [verb, body] of [['approve', { categoryIds: [def] }], ['reject', undefined]]) {
      const res = await act(b, id, verb, body);
      assert.deepEqual([res.status, res.body.error.code], [409, 'SHARE_REQUEST_ALREADY_PROCESSED'], `${id} ${verb}`);
    }
  }
  assert.equal(await snapshotTables(app.pool), before);
});

test('FR-14-4 같은 요청을 동시에 승인하면 하나만 성공하고 공유는 하나다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const def = await api.defaultCategoryId(b);
  const r = await send(a, b.email);
  const results = await Promise.all([1, 2, 3].map(() => act(b, r.body.id, 'approve', { categoryIds: [def] })));
  assert.deepEqual(results.map((x) => x.status).sort(), [201, 409, 409]);
  assert.equal(await count('shares'), 1);
});

test('PR-13 승인 중 오류가 나면 요청이 pending으로 남고 공유 행이 없다(롤백)', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const def = await api.defaultCategoryId(b);
  const r = await send(a, b.email);
  await app.pool.query(`CREATE FUNCTION fail_shared_category() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'test failure'; END $$`);
  await app.pool.query('CREATE TRIGGER trg_fail_shared_category BEFORE INSERT ON shared_categories FOR EACH ROW EXECUTE FUNCTION fail_shared_category()');
  try {
    const res = await act(b, r.body.id, 'approve', { categoryIds: [def] });
    assert.deepEqual([res.status, res.body.error.code], [500, 'COMMON_INTERNAL_ERROR']);
    assert.ok(!/test failure|shared_categories/.test(res.text));
  } finally {
    await app.pool.query('DROP TRIGGER trg_fail_shared_category ON shared_categories');
    await app.pool.query('DROP FUNCTION fail_shared_category()');
  }
  assert.deepEqual((await app.pool.query('SELECT status FROM share_requests')).rows, [{ status: 'pending' }]);
  assert.equal(await count('shares'), 0);
  assert.equal((await act(b, r.body.id, 'approve', { categoryIds: [def] })).status, 201); // 다시 처리할 수 있다
});
