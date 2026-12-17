// BE-15 카테고리 삭제 (FR-03의 2~5번, Q-08, Q-12, PR-13, D-6)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';
import { createApi, snapshotTables } from '../helpers/api.js';

let app;
let api;
before(async () => { app = await startTestApp(); api = createApi(app); });
after(() => app.close());
beforeEach(async () => { await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE'); app.logger.lines.length = 0; });

const del = (u, id, q = '') => api.call('DELETE', `/api/v1/categories/${id}${q}`, u);
const count = async (table) => (await app.pool.query(`SELECT count(*)::int n FROM ${table}`)).rows[0].n;

test('FR-03-2 삭제하면 일정 수가 줄지 않고 일정이 \'기본\'에서 조회된다(SC-03-3)', async () => {
  const a = await api.user('a@x.com');
  const work = await api.category(a, '회사');
  const s1 = await api.schedule(a, { categoryId: work });
  const s2 = await api.schedule(a, { categoryId: work, recurrence: 'weekly' });
  const r = await del(a, work);
  assert.equal(r.status, 204);
  assert.equal(await count('schedules'), 2);
  for (const s of [s1, s2]) {
    const g = await api.call('GET', `/api/v1/schedules/${s.id}`, a);
    assert.deepEqual([g.body.category.name, g.body.category.isDefault], ['기본', true]);
  }
  assert.ok(!(await api.call('GET', '/api/v1/categories', a)).body.some((c) => c.id === work));
  assert.equal((await del(a, work)).status, 404); // 이미 지워짐
  const line = app.logger.lines.find((l) => l.message === 'category.deleted');
  assert.deepEqual([line.categoryId, line.movedScheduleCount], [work, 2]);
});

test('FR-03-3 \'기본\' 삭제는 400 CATEGORY_DEFAULT_IMMUTABLE이고 DB가 그대로다', async () => {
  const a = await api.user('a@x.com');
  const def = await api.defaultCategoryId(a);
  const before = await snapshotTables(app.pool);
  const r = await del(a, def);
  assert.equal(r.status, 400);
  assert.equal(r.body.error.code, 'CATEGORY_DEFAULT_IMMUTABLE');
  assert.equal(await snapshotTables(app.pool), before);
});

test('FR-03-4 \'기본\'이 공유 중이어도 서버는 거부하지 않고(경고는 화면 절차, U-09) 옮긴 일정이 요청자에게 보인다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const bDefault = await api.defaultCategoryId(b);
  const priv = await api.category(b, '개인');
  const s = await api.schedule(b, { title: '개인 일정', categoryId: priv });
  await api.share(a, b, [bDefault]);
  assert.equal((await api.call('GET', `/api/v1/schedules/${s.id}`, a)).status, 404); // 아직 A에게 안 보인다
  const ok = await del(b, priv);
  assert.equal(ok.status, 204);
  const moved = await api.call('GET', `/api/v1/schedules/${s.id}`, a); // '기본'으로 옮겨져 A에게 노출 (Q-08)
  assert.deepEqual([moved.status, moved.body.category.name, moved.body.isOwn], [200, '기본', false]);
});

test('FR-03-4 \'기본\'이 공유 중이 아니면 확인 없이 삭제된다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const work = await api.category(b, '업무');
  const temp = await api.category(b, '임시');
  await api.share(a, b, [work]); // '기본'이 아닌 카테고리만 공유
  assert.equal((await del(b, temp)).status, 204);
});

test('FR-03-5 공유 중인 카테고리 삭제는 409 CATEGORY_SHARED, 공유의 마지막 카테고리이면 CATEGORY_SHARED_LAST이고 DB가 그대로다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const c = await api.user('c@x.com');
  const work = await api.category(b, '업무');
  const team = await api.category(b, '팀');
  await api.share(a, b, [work, team]); // A: 업무+팀
  await api.share(c, b, [team]); // C: 팀만 → 팀은 C 공유의 마지막
  await api.schedule(b, { categoryId: work });
  const before = await snapshotTables(app.pool);
  const shared = await del(b, work);
  assert.deepEqual([shared.status, shared.body.error.code], [409, 'CATEGORY_SHARED']);
  const last = await del(b, team);
  assert.deepEqual([last.status, last.body.error.code], [409, 'CATEGORY_SHARED_LAST']);
  assert.equal(await snapshotTables(app.pool), before);
  assert.ok(app.logger.lines.some((l) => l.message === 'category.delete.rejected' && l.reason === 'CATEGORY_SHARED_LAST'));
});

test('FR-03-5 공유가 종료되면 그 카테고리를 삭제할 수 있다(D-6)', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const work = await api.category(b, '업무');
  const share = await api.share(a, b, [work]);
  assert.equal((await del(b, work)).status, 409);
  assert.equal((await api.call('POST', `/api/v1/shares/${share.id}/stop`, b)).status, 200);
  assert.equal((await del(b, work)).status, 204);
});

test('PR-25 다른 사용자의 카테고리 삭제는 404, 비로그인은 401이고 DB가 그대로다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const work = await api.category(b, '업무');
  await api.share(a, b, [work]);
  const before = await snapshotTables(app.pool);
  for (const [u, id] of [[a, work], [a, await api.defaultCategoryId(b)], [a, 99999], [a, 'abc']]) {
    const r = await del(u, id);
    assert.equal(r.status, 404, String(id));
    assert.equal(r.body.error.code, 'CATEGORY_NOT_FOUND');
  }
  assert.equal((await del(null, work)).status, 401);
  assert.equal(await snapshotTables(app.pool), before);
});

test('PR-13 일정 이동 뒤 삭제가 실패하면 일정 이동도 롤백된다', async () => {
  const a = await api.user('a@x.com');
  const work = await api.category(a, '업무');
  await api.schedule(a, { categoryId: work });
  await app.pool.query(`CREATE FUNCTION fail_category_delete() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'test failure'; END $$`);
  await app.pool.query('CREATE TRIGGER trg_fail_category_delete BEFORE DELETE ON categories FOR EACH ROW EXECUTE FUNCTION fail_category_delete()');
  try {
    const before = await snapshotTables(app.pool);
    const r = await del(a, work);
    assert.equal(r.status, 500);
    assert.equal(r.body.error.code, 'COMMON_INTERNAL_ERROR');
    assert.equal(await snapshotTables(app.pool), before);
  } finally {
    await app.pool.query('DROP TRIGGER trg_fail_category_delete ON categories');
    await app.pool.query('DROP FUNCTION fail_category_delete()');
  }
});
