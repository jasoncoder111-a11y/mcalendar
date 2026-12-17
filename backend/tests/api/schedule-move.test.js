// BE-19 드래그 이동 (FR-12의 1~3·5번, FR-18의 3번, BR-07, Q-03, Q-16, PR-13)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';
import { createApi, snapshotTables } from '../helpers/api.js';

let app;
let api;
before(async () => { app = await startTestApp(); api = createApi(app); });
after(() => app.close());
beforeEach(async () => { await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE'); app.logger.lines.length = 0; });

const move = (u, id, body, q = '') => api.call('POST', `/api/v1/schedules/${id}/move${q}`, u, body);
const get = (u, id) => api.call('GET', `/api/v1/schedules/${id}`, u);
const pick = (s) => [s.startDate, s.endDate, s.startTime, s.endTime];
const completions = async () => (await app.pool.query('SELECT occurrence_start_date AS d FROM occurrence_completions ORDER BY 1')).rows.map((r) => r.d);

test('FR-12-1 월뷰에서 12/16~17 일정을 20일로 옮기면 20~21일이 되고 시간은 같으며 다시 조회해도 유지된다(SC-09-1~2)', async () => {
  const a = await api.user('a@x.com');
  const s = await api.schedule(a, { startDate: '2026-12-16', endDate: '2026-12-17', startTime: '10:00', endTime: '11:00' });
  const r = await move(a, s.id, { toStartDate: '2026-12-20' });
  assert.equal(r.status, 200);
  assert.deepEqual(pick(r.body), ['2026-12-20', '2026-12-21', '10:00', '11:00']);
  assert.equal(r.body.status, 'not_started');
  assert.deepEqual(pick((await get(a, s.id)).body), ['2026-12-20', '2026-12-21', '10:00', '11:00']);
  const allDay = await api.schedule(a, { startDate: '2026-12-16', endDate: '2026-12-17' });
  assert.deepEqual(pick((await move(a, allDay.id, { fromOccurrenceStartDate: '2026-12-16', toStartDate: '2026-12-10' })).body),
    ['2026-12-10', '2026-12-11', null, null]);
});

test('FR-12-2 주·일뷰에서 10~11시 일정을 14시로 옮기면 14~15시다. 자정을 넘으면 종료일자가 바뀐다', async () => {
  const a = await api.user('a@x.com');
  const s = await api.schedule(a, { startDate: '2026-12-18', endDate: '2026-12-18', startTime: '10:00', endTime: '11:00' });
  assert.deepEqual(pick((await move(a, s.id, { toStartDate: '2026-12-18', toStartTime: '14:00' })).body),
    ['2026-12-18', '2026-12-18', '14:00', '15:00']);
  assert.deepEqual(pick((await move(a, s.id, { toStartDate: '2026-12-19', toStartTime: '23:30' })).body),
    ['2026-12-19', '2026-12-20', '23:30', '00:30']);
});

test('FR-12-3 공유받은 일정의 이동은 403이고 DB가 그대로다. 범위 밖은 404, 비로그인은 401(SC-17-5)', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const c = await api.user('c@x.com');
  const work = await api.category(b, '업무');
  await api.share(a, b, [work]);
  const s = await api.schedule(b, { title: 'B일정', categoryId: work });
  const w = await api.schedule(b, { categoryId: work, startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' });
  const before = await snapshotTables(app.pool);
  const r = await move(a, s.id, { toStartDate: '2026-12-20' });
  assert.deepEqual([r.status, r.body.error.code], [403, 'SCHEDULE_FORBIDDEN']);
  assert.equal((await move(a, w.id, { fromOccurrenceStartDate: '2026-12-16', toStartDate: '2026-12-18' }, '?confirmRecurrence=true')).status, 403);
  const hidden = await move(c, s.id, { toStartDate: '2026-12-20' });
  assert.deepEqual([hidden.status, hidden.body.error.code], [404, 'SCHEDULE_NOT_FOUND']);
  assert.ok(!hidden.text.includes('B일정'));
  assert.equal((await move(null, s.id, { toStartDate: '2026-12-20' })).status, 401);
  assert.equal(await snapshotTables(app.pool), before);
});

test('FR-12-5 FR-18-3 반복 일정 이동은 확인이 있어야 하고 모든 회차와 회차 완료 기록이 같은 간격으로 옮겨진다(Q-03, Q-16)', async () => {
  const a = await api.user('a@x.com');
  const w = await api.schedule(a, { startDate: '2026-12-02', endDate: '2026-12-02', startTime: '10:00', endTime: '11:00', recurrence: 'weekly', recurrenceEndDate: '2026-12-30' });
  await api.call('PUT', `/api/v1/schedules/${w.id}/occurrences/2026-12-09/completion`, a);
  const body = { fromOccurrenceStartDate: '2026-12-16', toStartDate: '2026-12-18' };
  const before = await snapshotTables(app.pool);
  const noConfirm = await move(a, w.id, body);
  assert.deepEqual([noConfirm.status, noConfirm.body.error.code], [400, 'SCHEDULE_RECURRENCE_CONFIRM_REQUIRED']);
  assert.equal(await snapshotTables(app.pool), before);
  const r = await move(a, w.id, body, '?confirmRecurrence=true');
  assert.equal(r.status, 200);
  assert.deepEqual([...pick(r.body), r.body.recurrenceEndDate], ['2026-12-04', '2026-12-04', '10:00', '11:00', '2027-01-01']);
  assert.deepEqual(await completions(), ['2026-12-11']);
  const cal = await api.call('GET', '/api/v1/occurrences?from=2026-12-01&to=2027-01-31', a);
  assert.deepEqual(cal.body.map((o) => [o.occurrenceStartDate, o.isCompleted]),
    [['2026-12-04', false], ['2026-12-11', true], ['2026-12-18', false], ['2026-12-25', false], ['2027-01-01', false]]);
});

test('FR-12-5 반복 일정의 시간 이동은 모든 회차의 시간을 바꾸고 날짜가 같으면 완료 기록을 유지한다', async () => {
  const a = await api.user('a@x.com');
  const w = await api.schedule(a, { startDate: '2026-12-02', endDate: '2026-12-02', startTime: '10:00', endTime: '11:00', recurrence: 'weekly' });
  await api.call('PUT', `/api/v1/schedules/${w.id}/occurrences/2026-12-09/completion`, a);
  const r = await move(a, w.id, { fromOccurrenceStartDate: '2026-12-09', toStartDate: '2026-12-09', toStartTime: '14:00' }, '?confirmRecurrence=true');
  assert.deepEqual(pick(r.body), ['2026-12-02', '2026-12-02', '14:00', '15:00']);
  assert.deepEqual(await completions(), ['2026-12-09']);
});

test('FR-18-2 이동 결과 한 회차가 주기보다 길어지면 400이고 DB가 그대로다', async () => {
  const a = await api.user('a@x.com');
  const d = await api.schedule(a, { startDate: '2026-12-16', endDate: '2026-12-16', startTime: '22:00', endTime: '23:30', recurrence: 'daily' });
  const before = await snapshotTables(app.pool);
  const r = await move(a, d.id, { fromOccurrenceStartDate: '2026-12-17', toStartDate: '2026-12-17', toStartTime: '23:00' }, '?confirmRecurrence=true');
  assert.deepEqual([r.status, r.body.error.code], [400, 'SCHEDULE_OCCURRENCE_TOO_LONG']);
  assert.equal(await snapshotTables(app.pool), before);
});

test('BR-07 회차가 아닌 날짜, 종일 일정의 시간 이동, 형식 오류는 400이고 DB가 그대로다', async () => {
  const a = await api.user('a@x.com');
  const w = await api.schedule(a, { startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' });
  const plain = await api.schedule(a, { startDate: '2026-12-16', endDate: '2026-12-17' });
  const before = await snapshotTables(app.pool);
  const cases = [
    [w.id, { fromOccurrenceStartDate: '2026-12-10', toStartDate: '2026-12-12' }, 'SCHEDULE_NOT_OCCURRENCE'],
    [plain.id, { fromOccurrenceStartDate: '2026-12-17', toStartDate: '2026-12-20' }, 'SCHEDULE_NOT_OCCURRENCE'],
    [plain.id, { toStartDate: '2026-12-20', toStartTime: '10:00' }, 'SCHEDULE_MOVE_TIME_NOT_ALLOWED'],
    [plain.id, {}, 'REQUEST_VALIDATION_FAILED'],
    [plain.id, { toStartDate: '2026/12/20' }, 'REQUEST_VALIDATION_FAILED'],
    [plain.id, { toStartDate: '2026-12-20', toStartTime: '25:00' }, 'REQUEST_VALIDATION_FAILED'],
    [plain.id, { toStartDate: '2026-12-20', fromOccurrenceStartDate: 'x' }, 'REQUEST_VALIDATION_FAILED'],
  ];
  for (const [id, body, code] of cases) {
    const r = await move(a, id, body, '?confirmRecurrence=true');
    assert.deepEqual([r.status, r.body.error.code], [400, code], JSON.stringify(body));
  }
  assert.equal(await snapshotTables(app.pool), before);
});

test('PR-33 이동 로그에 일수와 id만 있고 제목이 없다', async () => {
  const a = await api.user('a@x.com');
  const s = await api.schedule(a, { title: '로그 금지 제목' });
  await move(a, s.id, { toStartDate: '2026-12-20' });
  const line = app.logger.lines.find((l) => l.message === 'schedule.moved');
  assert.deepEqual([line.scheduleId, line.dayDelta], [s.id, 4]);
  assert.ok(!JSON.stringify(app.logger.lines).includes('로그 금지 제목'));
});
