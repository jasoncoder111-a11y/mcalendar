// BE-24 SC-17 권한 위반 요청과 PR-25 추가 항목 (NFR-03, NFR-05, NFR-06, NFR-07, PR-10, PR-11, PR-24, PR-25)
// 각 테스트는 오류 응답, DB 불변, 응답에 범위 밖 문자열(일정 제목, 카테고리 이름) 없음을 함께 확인한다
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { startTestApp, TEST_JWT_SECRET } from '../helpers/test-app.js';
import { createApi, snapshotTables } from '../helpers/api.js';
import { createSc17Fixture, SC17_PRIVATE_CATEGORY, SC17_TITLES } from '../helpers/sc17.js';

const ALLOWED_ORIGIN = 'http://localhost:5173';
let app;
let f;
before(async () => { app = await startTestApp({ CORS_ALLOWED_ORIGINS: ALLOWED_ORIGIN }); });
after(() => app.close());
beforeEach(async () => {
  await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE');
  f = await createSc17Fixture(app);
  app.logger.lines.length = 0;
});

const snapshot = () => snapshotTables(app.pool, ['users', 'sessions', 'refresh_tokens', 'categories', 'schedules', 'occurrence_completions', 'share_requests', 'shares', 'shared_categories']);
const call = (method, path, user, body, headers) => app.request(method, path, { token: user?.token, body, headers });
const SECRETS = [SC17_TITLES.bWork, SC17_TITLES.bWeekly, SC17_TITLES.bPrivate, SC17_PRIVATE_CATEGORY];
function assertRejected(r, status, code, hidden = SECRETS) {
  assert.equal(r.status, status, r.text);
  assert.equal(r.body.error.code, code);
  for (const s of hidden) assert.ok(!r.text.includes(s), `응답에 범위 밖 문자열: ${s}`);
}

test('SC-17-1 로그인하지 않은 일정·카테고리·공유 요청은 모두 401이고 DB가 그대로다(FR-01-3)', async () => {
  const { bWorkSchedule: s, bWork, share, shareRequestId } = f;
  const before = await snapshot();
  const requests = [
    ['GET', '/api/v1/categories'], ['POST', '/api/v1/categories', { name: 'x' }], ['PATCH', `/api/v1/categories/${bWork}`, { name: 'x' }],
    ['DELETE', `/api/v1/categories/${bWork}`],
    ['GET', '/api/v1/schedules'], ['POST', '/api/v1/schedules', { title: 'x', startDate: '2026-12-16', endDate: '2026-12-16' }],
    ['GET', `/api/v1/schedules/${s.id}`], ['PUT', `/api/v1/schedules/${s.id}`, { title: 'x', startDate: '2026-12-16', endDate: '2026-12-16' }],
    ['DELETE', `/api/v1/schedules/${s.id}`], ['PUT', `/api/v1/schedules/${s.id}/completion`], ['DELETE', `/api/v1/schedules/${s.id}/completion`],
    ['PUT', `/api/v1/schedules/${f.bWeekly.id}/occurrences/2026-12-09/completion`], ['POST', `/api/v1/schedules/${s.id}/move`, { toStartDate: '2026-12-20' }],
    ['GET', '/api/v1/occurrences?from=2026-12-01&to=2026-12-31'], ['GET', '/api/v1/visible-categories'],
    ['GET', '/api/v1/share-requests?role=sent'], ['POST', '/api/v1/share-requests', { ownerEmail: 'b@x.com', reason: 'x' }],
    ['POST', `/api/v1/share-requests/${shareRequestId}/approve`, { categoryIds: [bWork] }], ['POST', `/api/v1/share-requests/${shareRequestId}/reject`],
    ['POST', `/api/v1/share-requests/${shareRequestId}/withdraw`],
    ['GET', '/api/v1/shares?role=owner'], ['POST', `/api/v1/shares/${share.id}/cancel`], ['POST', `/api/v1/shares/${share.id}/stop`],
    ['PUT', `/api/v1/shares/${share.id}/categories`, { categoryIds: [bWork] }],
  ];
  for (const [method, path, body] of requests) {
    assertRejected(await call(method, path, null, body), 401, 'AUTH_UNAUTHENTICATED');
  }
  assert.equal(await snapshot(), before);
});

test('SC-17-2 A가 공유받은 B의 일정을 수정·삭제하면 403이고 DB가 그대로다(FR-05-3)', async () => {
  const { a, bWorkSchedule: s, bWeekly: w } = f;
  const before = await snapshot();
  const input = { title: '탈취', startDate: '2026-12-16', endDate: '2026-12-16', categoryId: null };
  assertRejected(await call('PUT', `/api/v1/schedules/${s.id}`, a, input), 403, 'SCHEDULE_FORBIDDEN', [SC17_TITLES.bPrivate]);
  assertRejected(await call('DELETE', `/api/v1/schedules/${s.id}`, a), 403, 'SCHEDULE_FORBIDDEN', [SC17_TITLES.bPrivate]);
  assertRejected(await call('PUT', `/api/v1/schedules/${w.id}?confirmRecurrence=true`, a, { ...input, recurrence: 'weekly' }), 403, 'SCHEDULE_FORBIDDEN', [SC17_TITLES.bPrivate]);
  assertRejected(await call('DELETE', `/api/v1/schedules/${w.id}?confirmRecurrence=true`, a), 403, 'SCHEDULE_FORBIDDEN', [SC17_TITLES.bPrivate]);
  assert.equal(await snapshot(), before);
  assert.ok(app.logger.lines.some((l) => l.level === 'warn' && l.status === 403 && l.userId === a.id)); // PR-33
});

test('SC-17-3 C가 공유받지 않은 B의 일정을 조회하면 404이고 목록·캘린더에도 없다(FR-05-4)', async () => {
  const { c, b, bWorkSchedule: s } = f;
  assertRejected(await call('GET', `/api/v1/schedules/${s.id}`, c), 404, 'SCHEDULE_NOT_FOUND');
  for (const path of [`/api/v1/schedules?ownerIds=${b.id}`, '/api/v1/schedules', `/api/v1/occurrences?from=2026-12-01&to=2026-12-31&ownerIds=${b.id}`]) {
    const r = await call('GET', path, c);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, []);
  }
  const v = await call('GET', '/api/v1/visible-categories', c);
  assert.ok(!v.text.includes('b@x.com') && !v.text.includes('업무'));
});

test('SC-17-4 A가 B의 일정을 완료 지정·해제하면 403이고 DB가 그대로다(FR-06-3)', async () => {
  const { a, b, bWorkSchedule: s, bWeekly: w } = f;
  await call('PUT', `/api/v1/schedules/${w.id}/occurrences/2026-12-02/completion`, b);
  const before = await snapshot();
  for (const [method, path] of [
    ['PUT', `/api/v1/schedules/${s.id}/completion`], ['DELETE', `/api/v1/schedules/${s.id}/completion`],
    ['PUT', `/api/v1/schedules/${w.id}/occurrences/2026-12-09/completion`], ['DELETE', `/api/v1/schedules/${w.id}/occurrences/2026-12-02/completion`],
  ]) {
    assertRejected(await call(method, path, a), 403, 'SCHEDULE_FORBIDDEN', [SC17_TITLES.bPrivate]);
  }
  assert.equal(await snapshot(), before);
});

test('SC-17-5 A가 B의 일정을 드래그로 이동하면 403이고 DB가 그대로다(FR-12-3)', async () => {
  const { a, bWorkSchedule: s, bWeekly: w } = f;
  const before = await snapshot();
  assertRejected(await call('POST', `/api/v1/schedules/${s.id}/move`, a, { toStartDate: '2026-12-20' }), 403, 'SCHEDULE_FORBIDDEN', [SC17_TITLES.bPrivate]);
  assertRejected(await call('POST', `/api/v1/schedules/${s.id}/move`, a, { toStartDate: '2026-12-16', toStartTime: '14:00' }), 403, 'SCHEDULE_FORBIDDEN', [SC17_TITLES.bPrivate]);
  assertRejected(await call('POST', `/api/v1/schedules/${w.id}/move?confirmRecurrence=true`, a,
    { fromOccurrenceStartDate: '2026-12-16', toStartDate: '2026-12-18' }), 403, 'SCHEDULE_FORBIDDEN', [SC17_TITLES.bPrivate]);
  assert.equal(await snapshot(), before);
});

test('SC-17-6 C가 A의 요청을 승인·거절하면 404, B가 이미 처리한 요청을 다시 처리하면 409이고 DB가 그대로다(FR-14-4)', async () => {
  const { a, b, c, bWork, shareRequestId } = f;
  const cDefault = await f.api.defaultCategoryId(c);
  const pending = await f.api.requestShare(a, c); // A → C 대기 요청: B는 제3자
  const before = await snapshot();
  assertRejected(await call('POST', `/api/v1/share-requests/${shareRequestId}/approve`, c, { categoryIds: [cDefault] }), 404, 'SHARE_REQUEST_NOT_FOUND');
  assertRejected(await call('POST', `/api/v1/share-requests/${shareRequestId}/reject`, c), 404, 'SHARE_REQUEST_NOT_FOUND');
  assertRejected(await call('POST', `/api/v1/share-requests/${pending.body.id}/approve`, b, { categoryIds: [bWork] }), 404, 'SHARE_REQUEST_NOT_FOUND');
  assertRejected(await call('POST', `/api/v1/share-requests/${pending.body.id}/reject`, b), 404, 'SHARE_REQUEST_NOT_FOUND');
  assertRejected(await call('POST', `/api/v1/share-requests/${shareRequestId}/approve`, b, { categoryIds: [bWork] }), 409, 'SHARE_REQUEST_ALREADY_PROCESSED');
  assertRejected(await call('POST', `/api/v1/share-requests/${shareRequestId}/reject`, b), 409, 'SHARE_REQUEST_ALREADY_PROCESSED');
  assert.equal(await snapshot(), before);
});

test('SC-17-7 A가 B의 승인되지 않은 카테고리를 조회하면 이름과 일정이 응답에 없다(FR-15-1)', async () => {
  const { a, b, bPrivate, bPrivateSchedule } = f;
  assertRejected(await call('GET', `/api/v1/schedules/${bPrivateSchedule.id}`, a), 404, 'SCHEDULE_NOT_FOUND');
  for (const path of [
    `/api/v1/schedules?categoryIds=${bPrivate}`, `/api/v1/schedules?ownerIds=${b.id}&categoryIds=${bPrivate}`,
    `/api/v1/occurrences?from=2026-12-01&to=2026-12-31&categoryIds=${bPrivate}`,
  ]) {
    const r = await call('GET', path, a);
    assert.deepEqual([r.status, r.body], [200, []], path);
  }
  for (const path of ['/api/v1/schedules', '/api/v1/occurrences?from=2026-12-01&to=2026-12-31', '/api/v1/visible-categories',
    '/api/v1/shares?role=requester', '/api/v1/categories', `/api/v1/schedules/${f.bWorkSchedule.id}`]) {
    const r = await call('GET', path, a);
    assert.equal(r.status, 200, path);
    assert.ok(!r.text.includes(SC17_PRIVATE_CATEGORY) && !r.text.includes(SC17_TITLES.bPrivate), path);
  }
  const before = await snapshot();
  assertRejected(await call('PUT', `/api/v1/schedules/${bPrivateSchedule.id}/completion`, a), 404, 'SCHEDULE_NOT_FOUND');
  assertRejected(await call('POST', `/api/v1/schedules/${bPrivateSchedule.id}/move`, a, { toStartDate: '2026-12-20' }), 404, 'SCHEDULE_NOT_FOUND');
  assert.equal(await snapshot(), before);
});

test('SC-17-8 C가 A와 B 사이의 공유를 취소·중단하면 404이고 DB가 그대로다(FR-16-4)', async () => {
  const { c, share } = f;
  const before = await snapshot();
  assertRejected(await call('POST', `/api/v1/shares/${share.id}/cancel`, c), 404, 'SHARE_NOT_FOUND');
  assertRejected(await call('POST', `/api/v1/shares/${share.id}/stop`, c), 404, 'SHARE_NOT_FOUND');
  assert.equal(await snapshot(), before);
});

test('SC-17-9 만료·위조·alg none·폐기된(로그아웃한) 액세스 토큰은 401이고 DB가 그대로다(FR-01-5, FR-01-7)', async () => {
  const { a } = f;
  const { sid } = jwt.decode(a.token);
  const expired = jwt.sign({ sub: String(a.id), sid }, TEST_JWT_SECRET, { algorithm: 'HS256', expiresIn: -10 });
  const forged = jwt.sign({ sub: String(a.id), sid }, 'wrong-secret-wrong-secret-wrong-secret-00', { algorithm: 'HS256', expiresIn: 60 });
  const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: String(a.id), sid })).toString('base64url')}.`;
  const before = await snapshot();
  for (const token of [expired, forged, none, 'garbage']) {
    assertRejected(await call('GET', '/api/v1/schedules', { token }), 401, 'AUTH_UNAUTHENTICATED');
    assertRejected(await call('POST', '/api/v1/schedules', { token }, { title: 'x', startDate: '2026-12-16', endDate: '2026-12-16' }), 401, 'AUTH_UNAUTHENTICATED');
  }
  assert.equal(await snapshot(), before);
  assert.equal((await call('POST', '/api/v1/auth/logout', null, { refreshToken: a.refreshToken })).status, 204);
  assertRejected(await call('GET', '/api/v1/schedules', a), 401, 'AUTH_UNAUTHENTICATED');
  assertRejected(await call('POST', '/api/v1/share-requests', a, { ownerEmail: 'c@x.com', reason: '요청' }), 401, 'AUTH_UNAUTHENTICATED');
  assert.equal((await app.pool.query('SELECT count(*)::int n FROM share_requests WHERE requester_id = $1', [a.id])).rows[0].n, 1);
});

test('SC-17-10 이미 교체된 리프레시 토큰으로 갱신하면 401이고 그 세션이 폐기된다(FR-01-9)', async () => {
  const { a } = f;
  const first = await call('POST', '/api/v1/auth/refresh', null, { refreshToken: a.refreshToken });
  assert.equal(first.status, 200);
  assertRejected(await call('POST', '/api/v1/auth/refresh', null, { refreshToken: a.refreshToken }), 401, 'AUTH_REFRESH_TOKEN_INVALID');
  assertRejected(await call('POST', '/api/v1/auth/refresh', null, { refreshToken: first.body.refreshToken }), 401, 'AUTH_REFRESH_TOKEN_INVALID');
  assertRejected(await call('GET', '/api/v1/schedules', { token: first.body.accessToken }), 401, 'AUTH_UNAUTHENTICATED');
  const { sid } = jwt.decode(a.token);
  assert.ok((await app.pool.query('SELECT revoked_at FROM sessions WHERE id = $1', [sid])).rows[0].revoked_at);
});

test('SC-17-11 허용 목록 밖 출처의 요청(갱신 포함)은 403이고 CORS 허용 헤더가 없으며 데이터가 변하지 않는다(NFR-07)', async () => {
  const { a, b, bWork, shareRequestId } = f;
  const evil = { Origin: 'http://evil.example' };
  const before = await snapshot();
  for (const [method, path, user, body] of [
    ['POST', '/api/v1/auth/refresh', null, { refreshToken: a.refreshToken }],
    ['POST', '/api/v1/auth/login', null, { email: 'a@x.com', password: 's3cret-pass' }],
    ['POST', '/api/v1/schedules', a, { title: 'x', startDate: '2026-12-16', endDate: '2026-12-16' }],
    ['POST', '/api/v1/share-requests', a, { ownerEmail: 'c@x.com', reason: '요청' }],
    ['POST', `/api/v1/share-requests/${shareRequestId}/approve`, b, { categoryIds: [bWork] }],
    ['PUT', `/api/v1/shares/${f.share.id}/categories`, b, { categoryIds: [bWork] }],
    ['GET', '/api/v1/schedules', a],
    ['OPTIONS', '/api/v1/schedules', null],
  ]) {
    const r = await call(method, path, user, body, method === 'OPTIONS' ? { ...evil, 'Access-Control-Request-Method': 'PUT' } : evil);
    assertRejected(r, 403, 'ORIGIN_NOT_ALLOWED');
    assert.equal(r.headers.get('access-control-allow-origin'), null, `${method} ${path}`);
  }
  assert.equal(await snapshot(), before);
  const ok = await call('POST', '/api/v1/auth/refresh', null, { refreshToken: a.refreshToken }, { Origin: ALLOWED_ORIGIN });
  assert.equal(ok.status, 200); // 허용 출처의 갱신은 된다
  assert.equal(ok.headers.get('access-control-allow-origin'), ALLOWED_ORIGIN);
  const pre = await call('OPTIONS', '/api/v1/shares/1/categories', null, undefined, { Origin: ALLOWED_ORIGIN, 'Access-Control-Request-Method': 'PUT' });
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('access-control-allow-methods'), /PUT/); // 일정 수정·완료·공유 카테고리 변경
});

// ---------------------------------------------------------------- PR-25 추가 항목
test('PR-25 다른 사용자의 카테고리 수정·삭제는 404이고 DB가 그대로다(FR-03)', async () => {
  const { a, c, bWork, bPrivate } = f;
  const before = await snapshot();
  for (const u of [a, c]) {
    for (const id of [bWork, bPrivate]) {
      assertRejected(await call('PATCH', `/api/v1/categories/${id}`, u, { name: '탈취' }), 404, 'CATEGORY_NOT_FOUND');
      assertRejected(await call('DELETE', `/api/v1/categories/${id}`, u), 404, 'CATEGORY_NOT_FOUND');
    }
  }
  assert.equal(await snapshot(), before);
});

test('PR-25 소유자가 아닌 사용자의 공유 카테고리 변경은 거부되고(요청자 403, 제3자 404) DB가 그대로다(FR-17)', async () => {
  const { a, c, bWork, share } = f;
  const before = await snapshot();
  assertRejected(await call('PUT', `/api/v1/shares/${share.id}/categories`, a, { categoryIds: [bWork, f.bPrivate] }), 403, 'SHARE_FORBIDDEN');
  assertRejected(await call('PUT', `/api/v1/shares/${share.id}/categories`, c, { categoryIds: [bWork] }), 404, 'SHARE_NOT_FOUND');
  assert.equal(await snapshot(), before);
});

test('PR-25 요청자가 아닌 사용자의 요청 철회는 거부되고(소유자 403, 제3자 404) DB가 그대로다(FR-13-6)', async () => {
  const { a, b, c } = f;
  const pending = await f.api.requestShare(c, b, '요청 이유 비공개');
  const before = await snapshot();
  assertRejected(await call('POST', `/api/v1/share-requests/${pending.body.id}/withdraw`, b), 403, 'SHARE_REQUEST_FORBIDDEN');
  assertRejected(await call('POST', `/api/v1/share-requests/${pending.body.id}/withdraw`, a), 404, 'SHARE_REQUEST_NOT_FOUND', ['요청 이유 비공개']);
  assert.equal(await snapshot(), before);
});

test('NFR-05-1 브라우저 없이(Origin 없음) API 호출만으로 가입, 로그인, 일정 등록, 공유 요청과 승인이 된다', async () => {
  const api = createApi(app);
  const owner = await api.user('owner@x.com');
  const requester = await api.user('req@x.com');
  assert.ok(owner.token && requester.token);
  const s = await api.schedule(owner, { title: '모바일 등록' });
  assert.equal(s.isOwn, true);
  const req = await api.requestShare(requester, owner);
  assert.equal(req.status, 201);
  const ok = await call('POST', `/api/v1/share-requests/${req.body.id}/approve`, owner, { categoryIds: [await api.defaultCategoryId(owner)] });
  assert.equal(ok.status, 201);
  assert.equal(ok.headers.get('access-control-allow-origin'), null);
  assert.equal(ok.headers.get('set-cookie'), null); // NFR-06
  const seen = await call('GET', `/api/v1/schedules/${s.id}`, requester);
  assert.deepEqual([seen.status, seen.body.isOwn], [200, false]);
});

test('PR-33 거부 로그는 warn이고 토큰·제목·이유가 남지 않는다', async () => {
  const { a, c, bWorkSchedule: s } = f;
  await call('GET', `/api/v1/schedules/${s.id}`, c);
  await call('DELETE', `/api/v1/schedules/${s.id}`, a);
  const logs = JSON.stringify(app.logger.lines);
  for (const secret of [a.token, a.refreshToken, c.token, ...SECRETS, '일정 공유 부탁드립니다']) assert.ok(!logs.includes(secret));
  assert.ok(app.logger.lines.filter((l) => l.message === 'request' && [403, 404].includes(l.status)).every((l) => l.level === 'warn'));
});
