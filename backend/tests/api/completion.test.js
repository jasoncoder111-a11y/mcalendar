// BE-14 완료 처리와 회차 완료 (FR-06의 2~3번, FR-19의 3번, ST-01, ST-03, Q-02)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';
import { createApi, snapshotTables } from '../helpers/api.js';

let app;
let api;
before(async () => { app = await startTestApp(); api = createApi(app); });
after(() => app.close());
beforeEach(async () => { await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE'); app.logger.lines.length = 0; });

const complete = (u, id) => api.call('PUT', `/api/v1/schedules/${id}/completion`, u);
const uncomplete = (u, id) => api.call('DELETE', `/api/v1/schedules/${id}/completion`, u);
const occ = (method, u, id, date) => api.call(method, `/api/v1/schedules/${id}/occurrences/${date}/completion`, u);
const completions = async () => (await app.pool.query('SELECT occurrence_start_date AS d FROM occurrence_completions ORDER BY 1')).rows.map((r) => r.d);

test('FR-06-2 완료로 지정하면 날짜와 관계없이 완료이고 해제하면 기한 경과로 돌아간다(SC-06 ③)', async () => {
  const a = await api.user('a@x.com');
  const s = await api.schedule(a, { startDate: '2026-12-14', endDate: '2026-12-15' });
  assert.equal(s.status, 'overdue');
  const c = await complete(a, s.id);
  assert.equal(c.status, 200);
  assert.deepEqual([c.body.isCompleted, c.body.status, c.body.id], [true, 'completed', s.id]);
  assert.equal((await complete(a, s.id)).body.status, 'completed'); // 멱등
  assert.equal((await api.call('GET', `/api/v1/schedules/${s.id}`, a)).body.status, 'completed');
  const u = await uncomplete(a, s.id);
  assert.deepEqual([u.status, u.body.isCompleted, u.body.status], [200, false, 'overdue']);
  assert.equal((await uncomplete(a, s.id)).body.status, 'overdue'); // 멱등
});

test('FR-06-2 시작 전·진행 중 일정도 완료 지정 후 해제하면 날짜 기준 상태로 돌아간다(ST-03)', async () => {
  const a = await api.user('a@x.com');
  const future = await api.schedule(a, { startDate: '2026-12-17', endDate: '2026-12-17' });
  const now = await api.schedule(a, { startDate: '2026-12-15', endDate: '2026-12-16', startTime: '09:00', endTime: '10:00' });
  for (const [s, expected] of [[future, 'not_started'], [now, 'in_progress']]) {
    assert.equal((await complete(a, s.id)).body.status, 'completed');
    assert.equal((await uncomplete(a, s.id)).body.status, expected);
  }
});

test('FR-06-3 공유받은 사용자의 완료 지정과 해제는 403이고 DB가 그대로다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const work = await api.category(b, '업무');
  await api.share(a, b, [work]);
  const s = await api.schedule(b, { categoryId: work });
  await complete(b, s.id); // B가 완료해 둔 상태에서 A의 해제도 거부
  const before = await snapshotTables(app.pool);
  for (const r of [await complete(a, s.id), await uncomplete(a, s.id)]) {
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, 'SCHEDULE_FORBIDDEN');
  }
  assert.equal(await snapshotTables(app.pool), before);
});

test('FR-06-3 공유받은 사용자의 회차 완료 지정과 해제는 403이고 DB가 그대로다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const work = await api.category(b, '업무');
  await api.share(a, b, [work]);
  const w = await api.schedule(b, { categoryId: work, startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' });
  await occ('PUT', b, w.id, '2026-12-02');
  const before = await snapshotTables(app.pool);
  for (const method of ['PUT', 'DELETE']) {
    const r = await occ(method, a, w.id, '2026-12-09');
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, 'SCHEDULE_FORBIDDEN');
  }
  assert.equal((await occ('DELETE', a, w.id, '2026-12-02')).status, 403);
  assert.equal(await snapshotTables(app.pool), before);
});

test('FR-06-3 범위 밖 일정의 완료는 404, 비로그인은 401이고 DB가 그대로다(PR-25)', async () => {
  const a = await api.user('a@x.com');
  const c = await api.user('c@x.com');
  const s = await api.schedule(a, { title: '비밀' });
  const w = await api.schedule(a, { startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' });
  const before = await snapshotTables(app.pool);
  const r = await complete(c, s.id);
  assert.equal(r.status, 404);
  assert.equal(r.body.error.code, 'SCHEDULE_NOT_FOUND');
  assert.ok(!r.text.includes('비밀'));
  assert.equal((await occ('PUT', c, w.id, '2026-12-09')).status, 404);
  assert.equal((await complete(null, s.id)).status, 401);
  assert.equal((await occ('PUT', null, w.id, '2026-12-09')).status, 401);
  assert.equal((await complete(a, 99999)).status, 404);
  assert.equal((await complete(a, 'abc')).status, 404);
  assert.equal(await snapshotTables(app.pool), before);
});

test('FR-19-3 한 회차(12/9) 완료가 다른 회차의 완료 여부를 바꾸지 않는다(SC-11-4)', async () => {
  const a = await api.user('a@x.com');
  const w = await api.schedule(a, { startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' });
  const r = await occ('PUT', a, w.id, '2026-12-09');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { scheduleId: w.id, occurrenceStartDate: '2026-12-09', isCompleted: true, status: 'completed' });
  assert.equal((await occ('PUT', a, w.id, '2026-12-09')).status, 200); // 멱등
  assert.deepEqual(await completions(), ['2026-12-09']);
  // 목록 상태는 12/16 회차 기준 진행 중이고 12/2가 미완료라 기한 경과 대상이다 (Q-02)
  const g = (await api.call('GET', `/api/v1/schedules/${w.id}`, a)).body;
  assert.deepEqual([g.status, g.hasOverdueOccurrence, g.isCompleted], ['in_progress', true, false]);
  // 12/16 회차를 완료하면 목록 상태는 완료, 12/2 해제 상태 유지
  await occ('PUT', a, w.id, '2026-12-16');
  assert.equal((await api.call('GET', `/api/v1/schedules/${w.id}`, a)).body.status, 'completed');
  // 해제는 그 회차만 지우고 날짜 기준 상태(12/9는 기한 경과)를 돌려준다
  const u = await occ('DELETE', a, w.id, '2026-12-09');
  assert.deepEqual(u.body, { scheduleId: w.id, occurrenceStartDate: '2026-12-09', isCompleted: false, status: 'overdue' });
  assert.deepEqual(await completions(), ['2026-12-16']);
  assert.equal((await occ('DELETE', a, w.id, '2026-12-09')).status, 200); // 멱등
  const future = await occ('PUT', a, w.id, '2026-12-23');
  assert.equal(future.body.status, 'completed');
  assert.equal((await occ('DELETE', a, w.id, '2026-12-23')).body.status, 'not_started');
});

test('FR-19-3 회차가 아닌 날짜, 반복 일정의 일반 완료, 비반복 일정의 회차 완료는 400이고 DB가 그대로다', async () => {
  const a = await api.user('a@x.com');
  const w = await api.schedule(a, { startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly', recurrenceEndDate: '2026-12-23' });
  const plain = await api.schedule(a, {});
  const before = await snapshotTables(app.pool);
  for (const date of ['2026-12-10', '2026-11-25', '2026-12-30']) { // 회차 아님, 첫 회차 전, 반복 종료일 뒤
    const r = await occ('PUT', a, w.id, date);
    assert.equal(r.status, 400, date);
    assert.equal(r.body.error.code, 'SCHEDULE_NOT_OCCURRENCE');
  }
  const recurring = await complete(a, w.id);
  assert.deepEqual([recurring.status, recurring.body.error.code], [400, 'SCHEDULE_RECURRING']);
  assert.equal((await uncomplete(a, w.id)).body.error.code, 'SCHEDULE_RECURRING');
  const notRecurring = await occ('PUT', a, plain.id, plain.startDate);
  assert.deepEqual([notRecurring.status, notRecurring.body.error.code], [400, 'SCHEDULE_NOT_RECURRING']);
  const badDate = await occ('PUT', a, w.id, '2026-13-01');
  assert.deepEqual([badDate.status, badDate.body.error.code], [400, 'REQUEST_VALIDATION_FAILED']);
  assert.equal(await snapshotTables(app.pool), before);
  assert.equal((await occ('PUT', a, w.id, '2026-12-23')).status, 200); // 반복 종료일 당일 회차는 포함 (Q-17)
});

test('Q-04 말일 보정된 회차(31일 매월 → 11/30)를 완료할 수 있다', async () => {
  const a = await api.user('a@x.com');
  const m = await api.schedule(a, { startDate: '2026-10-31', endDate: '2026-10-31', recurrence: 'monthly' });
  assert.equal((await occ('PUT', a, m.id, '2026-11-31')).status, 400); // 없는 날짜는 형식 오류
  assert.equal((await occ('PUT', a, m.id, '2026-11-30')).status, 200);
  assert.deepEqual(await completions(), ['2026-11-30']);
});

test('PR-33 완료 로그에는 사용자·일정 id만 있고 제목이 없다', async () => {
  const a = await api.user('a@x.com');
  const s = await api.schedule(a, { title: '로그 금지 제목' });
  await complete(a, s.id);
  const line = app.logger.lines.find((l) => l.message === 'schedule.completed');
  assert.deepEqual([line.userId, line.scheduleId], [a.id, s.id]);
  assert.ok(!JSON.stringify(app.logger.lines).includes('로그 금지 제목'));
});
