// BE-22 공유 관리 조회와 취소·중단, BE-23 공유 카테고리 변경 (FR-15, FR-16, FR-17, BR-12, BR-13, SH-01, SH-02, Q-06, Q-07, Q-11, D-6)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';
import { createApi, snapshotTables } from '../helpers/api.js';

let app;
let api;
before(async () => { app = await startTestApp(); api = createApi(app); });
after(() => app.close());
beforeEach(async () => { await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE'); app.logger.lines.length = 0; });

const shares = (u, role) => api.call('GET', `/api/v1/shares?role=${role}`, u);
const end = (u, id, verb) => api.call('POST', `/api/v1/shares/${id}/${verb}`, u);
const change = (u, id, categoryIds) => api.call('PUT', `/api/v1/shares/${id}/categories`, u, { categoryIds });
const titlesFor = async (u) => (await api.call('GET', '/api/v1/schedules', u)).body.map((s) => s.title);
const calendarFor = async (u) => (await api.call('GET', '/api/v1/occurrences?from=2026-12-01&to=2026-12-31', u)).body.map((o) => o.title);

// SC-13 결과: B가 '기본', '업무'를 A에게 공유한다. B에게 '개인'도 있다
async function sc14() {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const c = await api.user('c@x.com');
  const def = await api.defaultCategoryId(b);
  const work = await api.category(b, '업무');
  const priv = await api.category(b, '개인');
  await api.schedule(a, { title: 'A일정' });
  await api.schedule(b, { title: 'B기본' });
  const bWork = await api.schedule(b, { title: 'B업무', categoryId: work });
  await api.schedule(b, { title: 'B개인', categoryId: priv });
  const share = await api.share(a, b, [def, work]);
  return { a, b, c, def, work, priv, share, bWork };
}

// ---------------------------------------------------------------- BE-22
test('FR-15-1 요청자의 공유 관리 응답에도 승인되지 않은 카테고리 이름이 없다. 소유자 시점과 요청자 시점이 나뉜다', async () => {
  const { a, b, share } = await sc14();
  const asRequester = await shares(a, 'requester');
  assert.equal(asRequester.status, 200);
  assert.deepEqual(asRequester.body.map((s) => [s.id, s.status, s.owner.email, s.categories.map((x) => x.name)]),
    [[share.id, 'active', 'b@x.com', ['기본', '업무']]]);
  assert.ok(!asRequester.text.includes('개인'));
  assert.deepEqual((await shares(b, 'owner')).body.map((s) => [s.id, s.requester.email]), [[share.id, 'a@x.com']]);
  assert.deepEqual((await shares(a, 'owner')).body, []);
  assert.deepEqual((await shares(b, 'requester')).body, []);
  assert.deepEqual(await titlesFor(a), ['A일정', 'B기본', 'B업무']); // SC-14-1
});

test('FR-15-2 소유자가 수정한 내용이 요청자의 다시 조회에 반영되고 FR-15-3 새로 추가한 일정도 보인다(Q-07)', async () => {
  const { a, b, work, bWork } = await sc14();
  await api.call('PUT', `/api/v1/schedules/${bWork.id}`, b, { title: 'B업무(수정)', startDate: '2026-12-16', endDate: '2026-12-18', categoryId: work });
  await api.schedule(b, { title: 'B업무 새 일정', categoryId: work, startDate: '2026-12-20', endDate: '2026-12-20' });
  assert.deepEqual(await titlesFor(a), ['A일정', 'B기본', 'B업무(수정)', 'B업무 새 일정']);
  const view = await api.call('GET', `/api/v1/schedules/${bWork.id}`, a); // FR-15-5 읽기 전용 열람
  assert.deepEqual([view.status, view.body.endDate, view.body.isOwn], [200, '2026-12-18', false]);
});

test('FR-15-5 요청자는 공유된 일정을 열어 볼 수 있지만 수정·삭제·완료·드래그는 403이고 DB가 그대로다(Q-20, SC-14-6)', async () => {
  const { a, bWork } = await sc14();
  const view = await api.call('GET', `/api/v1/schedules/${bWork.id}`, a);
  assert.deepEqual([view.status, view.body.title, view.body.isOwn, view.body.owner.email], [200, 'B업무', false, 'b@x.com']);
  const before = await snapshotTables(app.pool);
  for (const [method, path, body] of [
    ['PUT', `/api/v1/schedules/${bWork.id}`, { title: '탈취', startDate: '2026-12-16', endDate: '2026-12-16' }],
    ['DELETE', `/api/v1/schedules/${bWork.id}`], ['PUT', `/api/v1/schedules/${bWork.id}/completion`],
    ['POST', `/api/v1/schedules/${bWork.id}/move`, { toStartDate: '2026-12-20' }],
  ]) {
    const r = await api.call(method, path, a, body);
    assert.deepEqual([r.status, r.body.error.code], [403, 'SCHEDULE_FORBIDDEN'], `${method} ${path}`);
  }
  assert.equal(await snapshotTables(app.pool), before);
});

test('FR-15-4 공유는 단방향이라 소유자에게는 요청자의 일정이 보이지 않는다(SC-14-5)', async () => {
  const { b } = await sc14();
  assert.deepEqual(await titlesFor(b), ['B기본', 'B업무', 'B개인']);
  assert.ok(!(await calendarFor(b)).includes('A일정'));
});

test('FR-16-1 요청자가 취소하면 요청자의 목록·캘린더에서 소유자 일정이 사라지고 소유자의 일정은 남는다. FR-16-2 공유 전체가 종료된다', async () => {
  const { a, b, share } = await sc14();
  const r = await end(a, share.id, 'cancel');
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.id, r.body.status, r.body.categories], [share.id, 'ended', []]);
  assert.deepEqual(await titlesFor(a), ['A일정']);
  assert.deepEqual(await calendarFor(a), ['A일정']);
  assert.deepEqual(await titlesFor(b), ['B기본', 'B업무', 'B개인']);
  const row = (await app.pool.query('SELECT status, ended_at FROM shares WHERE id = $1', [share.id])).rows[0];
  assert.equal(row.status, 'ended');
  assert.ok(row.ended_at);
  assert.equal((await app.pool.query('SELECT count(*)::int n FROM shared_categories')).rows[0].n, 0); // D-6
  assert.deepEqual((await shares(a, 'requester')).body, []);
  assert.deepEqual((await shares(b, 'owner')).body, []);
  assert.ok(app.logger.lines.some((l) => l.message === 'share.canceled' && l.shareId === share.id));
});

test('FR-16-1 소유자가 중단해도 결과가 같다', async () => {
  const { a, b, share } = await sc14();
  const r = await end(b, share.id, 'stop');
  assert.deepEqual([r.status, r.body.status], [200, 'ended']);
  assert.deepEqual(await titlesFor(a), ['A일정']);
  assert.deepEqual(await titlesFor(b), ['B기본', 'B업무', 'B개인']);
});

test('FR-16-3 종료된 공유는 되살릴 수 없고 새 요청과 승인으로 새 공유 행이 생긴다(SH-02, D-7)', async () => {
  const { a, b, def, share } = await sc14();
  await end(a, share.id, 'cancel');
  const before = await snapshotTables(app.pool);
  for (const [u, verb] of [[a, 'cancel'], [b, 'stop']]) {
    const r = await end(u, share.id, verb);
    assert.deepEqual([r.status, r.body.error.code], [409, 'SHARE_ALREADY_ENDED'], verb);
  }
  const revive = await change(b, share.id, [def]);
  assert.deepEqual([revive.status, revive.body.error.code], [409, 'SHARE_ALREADY_ENDED']);
  assert.equal(await snapshotTables(app.pool), before);
  const again = await api.share(a, b, [def]);
  assert.notEqual(again.id, share.id);
  assert.notEqual(again.shareRequestId, share.shareRequestId);
  assert.deepEqual(await titlesFor(a), ['A일정', 'B기본']);
});

test('FR-16-4 당사자가 아닌 사용자의 취소·중단은 404, 역할이 다르면 403이고 DB가 그대로다(SC-17-8)', async () => {
  const { a, b, c, share } = await sc14();
  const before = await snapshotTables(app.pool);
  for (const [u, verb, status, code] of [
    [c, 'cancel', 404, 'SHARE_NOT_FOUND'], [c, 'stop', 404, 'SHARE_NOT_FOUND'],
    [b, 'cancel', 403, 'SHARE_FORBIDDEN'], [a, 'stop', 403, 'SHARE_FORBIDDEN'],
    [null, 'cancel', 401, 'AUTH_UNAUTHENTICATED'],
  ]) {
    const r = await end(u, share.id, verb);
    assert.deepEqual([r.status, r.body.error.code], [status, code], `${u?.email} ${verb}`);
  }
  assert.equal((await end(a, 99999, 'cancel')).status, 404);
  assert.equal((await end(a, 'abc', 'cancel')).status, 404);
  assert.equal(await snapshotTables(app.pool), before);
  assert.deepEqual(await titlesFor(a), ['A일정', 'B기본', 'B업무']);
});

test('FR-15 공유 목록의 role이 없거나 틀리면 400, 비로그인은 401', async () => {
  const a = await api.user('a@x.com');
  for (const q of ['', '?role=all']) assert.equal((await api.call('GET', `/api/v1/shares${q}`, a)).status, 400, q);
  assert.equal((await shares(null, 'owner')).status, 401);
});

// ---------------------------------------------------------------- BE-23
test('FR-17-1 카테고리를 추가하면 요청자의 다음 조회부터 보이고 제외하면 보이지 않는다(SC-15-1~2)', async () => {
  const { a, b, work, priv, share } = await sc14();
  const add = await change(b, share.id, [await api.defaultCategoryId(b), work, priv]);
  assert.equal(add.status, 200);
  assert.deepEqual(add.body.categories.map((c) => c.name), ['기본', '업무', '개인']);
  assert.deepEqual(await titlesFor(a), ['A일정', 'B기본', 'B업무', 'B개인']);
  const remove = await change(b, share.id, [work]);
  assert.deepEqual([remove.status, remove.body.categories.map((c) => c.name)], [200, ['업무']]);
  assert.deepEqual(await titlesFor(a), ['A일정', 'B업무']);
  assert.deepEqual((await shares(a, 'requester')).body[0].categories.map((c) => c.name), ['업무']);
  assert.ok(app.logger.lines.some((l) => l.message === 'share.categories.changed' && l.removed === 2));
});

test('FR-17-2 마지막 남은 카테고리의 제외는 400 SHARE_LAST_CATEGORY이고 공유가 유지된다(SC-15-3)', async () => {
  const { a, b, work, share } = await sc14();
  await change(b, share.id, [work]);
  const before = await snapshotTables(app.pool);
  const r = await change(b, share.id, []);
  assert.deepEqual([r.status, r.body.error.code], [400, 'SHARE_LAST_CATEGORY']);
  assert.equal(await snapshotTables(app.pool), before);
  assert.deepEqual(await titlesFor(a), ['A일정', 'B업무']);
});

test('FR-17 소유자가 아닌 사용자의 변경(요청자 403, 제3자 404)과 다른 사용자의 카테고리는 거부되고 DB가 그대로다(PR-25)', async () => {
  const { a, b, c, work, share } = await sc14();
  const aDef = await api.defaultCategoryId(a);
  const before = await snapshotTables(app.pool);
  const byRequester = await change(a, share.id, [work]);
  assert.deepEqual([byRequester.status, byRequester.body.error.code], [403, 'SHARE_FORBIDDEN']);
  const byThird = await change(c, share.id, [work]);
  assert.deepEqual([byThird.status, byThird.body.error.code], [404, 'SHARE_NOT_FOUND']);
  const foreign = await change(b, share.id, [work, aDef]);
  assert.deepEqual([foreign.status, foreign.body.error.code], [400, 'SHARE_CATEGORY_INVALID']);
  assert.equal((await change(null, share.id, [work])).status, 401);
  const bad = await api.call('PUT', `/api/v1/shares/${share.id}/categories`, b, { categoryIds: 'x' });
  assert.deepEqual([bad.status, bad.body.error.code], [400, 'REQUEST_VALIDATION_FAILED']);
  assert.equal(await snapshotTables(app.pool), before);
});

test('FR-03-5 공유에서 제외한 카테고리는 이후 삭제할 수 있다', async () => {
  const { b, work, share } = await sc14();
  assert.equal((await api.call('DELETE', `/api/v1/categories/${work}`, b)).status, 409);
  await change(b, share.id, [await api.defaultCategoryId(b)]);
  const r = await api.call('DELETE', `/api/v1/categories/${work}?confirmDefaultShared=true`, b);
  assert.equal(r.status, 204);
});
