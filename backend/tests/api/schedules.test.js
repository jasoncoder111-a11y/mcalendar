import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';
import { insertShare } from '../helpers/fixtures.js';

let app;
before(async () => { app = await startTestApp(); });
after(() => app.close());
beforeEach(async () => { await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE'); app.logger.lines.length = 0; });

const PW = 's3cret-pass';
async function user(email) {
  const s = await app.request('POST', '/api/v1/auth/signup', { body: { email, password: PW } });
  const l = await app.request('POST', '/api/v1/auth/login', { body: { email, password: PW } });
  return { id: s.body.id, token: l.body.accessToken };
}
const post = (u, body) => app.request('POST', '/api/v1/schedules', { token: u?.token, body });
const get = (u, id) => app.request('GET', `/api/v1/schedules/${id}`, { token: u?.token });
const del = (u, id, q = '') => app.request('DELETE', `/api/v1/schedules/${id}${q}`, { token: u?.token });
const category = async (u, name) => (await app.request('POST', '/api/v1/categories', { token: u.token, body: { name } })).body.id;
const base = { title: '회의', startDate: '2026-12-16', endDate: '2026-12-16' };
const count = async () => (await app.pool.query('SELECT count(*)::int n FROM schedules')).rows[0].n;

test('FR-04-1 등록한 일정이 조회된다(종일, 반복 없음, 상태 계산)', async () => {
  const a = await user('a@x.com');
  const r = await post(a, { ...base, title: '  보고서 ' });
  assert.equal(r.status, 201);
  assert.equal(r.body.title, '보고서');
  assert.deepEqual([r.body.startTime, r.body.endTime, r.body.recurrence, r.body.recurrenceEndDate], [null, null, 'none', null]);
  assert.deepEqual([r.body.isOwn, r.body.isCompleted, r.body.status, r.body.hasOverdueOccurrence], [true, false, 'in_progress', false]);
  assert.deepEqual(r.body.owner, { id: a.id, email: 'a@x.com' });
  const g = await get(a, r.body.id);
  assert.equal(g.status, 200);
  assert.deepEqual(g.body, r.body);
});

test('FR-04-2 카테고리를 지정하지 않으면 \'기본\'이다', async () => {
  const a = await user('a@x.com');
  for (const body of [base, { ...base, categoryId: null }]) {
    const r = await post(a, body);
    assert.deepEqual(r.body.category, { id: 1, name: '기본', isDefault: true });
  }
  const work = await category(a, '업무');
  assert.equal((await post(a, { ...base, categoryId: work })).body.category.name, '업무');
});

test('PR-10 다른 사용자의 카테고리로는 등록할 수 없다', async () => {
  const a = await user('a@x.com');
  const b = await user('b@x.com');
  const bWork = await category(b, '업무');
  const r = await post(a, { ...base, categoryId: bWork });
  assert.equal(r.status, 400);
  assert.equal(r.body.error.code, 'SCHEDULE_CATEGORY_INVALID');
  assert.equal((await post(a, { ...base, categoryId: 9999 })).status, 400);
  assert.equal(await count(), 0);
});

test('PR-10 요청 본문의 ownerId는 무시되고 소유자는 토큰에서 정한다', async () => {
  const a = await user('a@x.com');
  const b = await user('b@x.com');
  const r = await post(a, { ...base, ownerId: b.id, isCompleted: true, id: 99 });
  assert.equal(r.body.owner.id, a.id);
  assert.equal(r.body.isCompleted, false);
  assert.notEqual(r.body.id, 99);
});

test('FR-04-3 시간이 하나만 있으면 400이고 DB가 그대로, 둘 다 있으면 등록된다', async () => {
  const a = await user('a@x.com');
  for (const t of [{ startTime: '10:00' }, { endTime: '10:00' }]) {
    const r = await post(a, { ...base, ...t });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'SCHEDULE_TIME_PAIR_REQUIRED');
  }
  assert.equal(await count(), 0);
  const ok = await post(a, { ...base, startTime: '09:00', endTime: '10:30' });
  assert.deepEqual([ok.status, ok.body.startTime, ok.body.endTime], [201, '09:00', '10:30']);
});

test('FR-04-4 종료가 빠르면 400이고 10:00~10:00은 허용된다', async () => {
  const a = await user('a@x.com');
  for (const body of [{ ...base, endDate: '2026-12-15' }, { ...base, startTime: '10:00', endTime: '09:59' }]) {
    const r = await post(a, body);
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'SCHEDULE_END_BEFORE_START');
  }
  assert.equal(await count(), 0);
  assert.equal((await post(a, { ...base, startTime: '10:00', endTime: '10:00' })).status, 201);
});

test('FR-04 형식 오류는 400 REQUEST_VALIDATION_FAILED', async () => {
  const a = await user('a@x.com');
  const bad = [{}, { ...base, title: '' }, { ...base, title: 'ㄱ'.repeat(101) }, { ...base, startDate: '2026-02-30' }, { ...base, startDate: '2026/12/16' },
    { ...base, endDate: undefined }, { ...base, startTime: '25:00', endTime: '26:00' }, { ...base, startTime: '9:00', endTime: '10:00' },
    { ...base, recurrence: 'hourly' }, { ...base, recurrence: 'weekly', recurrenceEndDate: 'soon' }, { ...base, categoryId: 'x' }, { ...base, categoryId: -1 }];
  for (const body of bad) {
    const r = await post(a, body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.body.error.code, 'REQUEST_VALIDATION_FAILED');
  }
  assert.equal((await post(a, [1])).status, 400);
  assert.equal(await count(), 0);
});

test('FR-18-1 반복 일정은 schedules 행이 하나만 늘고 FR-18-4 반복 종료일이 저장된다', async () => {
  const a = await user('a@x.com');
  const r = await post(a, { ...base, startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly', recurrenceEndDate: '2026-12-31' });
  assert.equal(r.status, 201);
  assert.equal(await count(), 1);
  assert.deepEqual([r.body.recurrence, r.body.recurrenceEndDate], ['weekly', '2026-12-31']);
  // Q-02 SC-11: 12/16 회차 기준 진행 중, 지난 미완료 회차(12/2)가 있다
  assert.deepEqual([r.body.status, r.body.hasOverdueOccurrence, r.body.isCompleted], ['in_progress', true, false]);
});

test('FR-18-2 8일짜리 매주 반복은 400이고 7일은 허용된다', async () => {
  const a = await user('a@x.com');
  const r = await post(a, { ...base, startDate: '2026-12-01', endDate: '2026-12-08', recurrence: 'weekly' });
  assert.equal(r.status, 400);
  assert.equal(r.body.error.code, 'SCHEDULE_OCCURRENCE_TOO_LONG');
  assert.equal(await count(), 0);
  assert.equal((await post(a, { ...base, startDate: '2026-12-01', endDate: '2026-12-07', recurrence: 'weekly' })).status, 201);
});

test('FR-18-4 반복 종료일이 시작일자보다 빠르거나 반복 없음에 종료일이 있으면 400', async () => {
  const a = await user('a@x.com');
  for (const body of [{ ...base, recurrence: 'daily', recurrenceEndDate: '2026-12-15' }, { ...base, recurrenceEndDate: '2026-12-30' }]) {
    const r = await post(a, body);
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'SCHEDULE_RECURRENCE_END_INVALID');
  }
  assert.equal(await count(), 0);
});

test('FR-18-6 반복 없음은 한 건이고 recurrence 기본값은 none, 반복 일정의 완료 기록은 상태에 반영된다', async () => {
  const a = await user('a@x.com');
  const plain = await post(a, base);
  assert.equal(plain.body.recurrence, 'none');
  const weekly = await post(a, { ...base, startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' });
  await app.pool.query("INSERT INTO occurrence_completions (schedule_id, occurrence_start_date) VALUES ($1, '2026-12-16')", [weekly.body.id]);
  assert.equal((await get(a, weekly.body.id)).body.status, 'completed');
});

test('FR-05-4 공유되지 않은 다른 사용자의 일정 단건 조회는 404이고 제목이 노출되지 않는다', async () => {
  const a = await user('a@x.com');
  const b = await user('b@x.com');
  const { body } = await post(b, { ...base, title: '비밀 일정' });
  const r = await get(a, body.id);
  assert.equal(r.status, 404);
  assert.equal(r.body.error.code, 'SCHEDULE_NOT_FOUND');
  assert.ok(!r.text.includes('비밀 일정'));
  assert.equal((await get(a, 99999)).status, 404);
  assert.equal((await get(a, 'abc')).status, 404);
});

test('FR-05-3 공유받은 일정은 열람되지만(isOwn=false) 삭제는 403이고 DB가 그대로다', async () => {
  const a = await user('a@x.com');
  const b = await user('b@x.com');
  const work = await category(b, '업무');
  const priv = await category(b, '개인');
  await insertShare(app.pool, { requesterId: a.id, ownerId: b.id, categoryIds: [work] });
  const shared = (await post(b, { ...base, title: '공유됨', categoryId: work })).body;
  const hidden = (await post(b, { ...base, title: '비공개', categoryId: priv })).body;
  const view = await get(a, shared.id);
  assert.equal(view.status, 200);
  assert.deepEqual([view.body.isOwn, view.body.owner.id], [false, b.id]);
  assert.equal((await get(a, hidden.id)).status, 404);
  const before = await count();
  const r = await del(a, shared.id);
  assert.equal(r.status, 403);
  assert.equal(r.body.error.code, 'SCHEDULE_FORBIDDEN');
  assert.equal(await count(), before);
  assert.equal((await del(a, hidden.id)).status, 404); // 범위 밖은 404
});

test('FR-05-2 삭제하면 소유자와 공유 중인 요청자의 조회에서 사라진다', async () => {
  const a = await user('a@x.com');
  const b = await user('b@x.com');
  const work = await category(b, '업무');
  await insertShare(app.pool, { requesterId: a.id, ownerId: b.id, categoryIds: [work] });
  const { body } = await post(b, { ...base, categoryId: work });
  assert.equal((await del(b, body.id)).status, 204);
  assert.equal((await get(b, body.id)).status, 404);
  assert.equal((await get(a, body.id)).status, 404);
  assert.equal(await count(), 0);
});

test('FR-18-3 Q-03 반복 일정 삭제는 확인이 있어야 하고 회차 완료 기록도 함께 지워진다(D-8)', async () => {
  const a = await user('a@x.com');
  const { body } = await post(a, { ...base, startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' });
  await app.pool.query("INSERT INTO occurrence_completions (schedule_id, occurrence_start_date) VALUES ($1, '2026-12-09')", [body.id]);
  const noConfirm = await del(a, body.id);
  assert.equal(noConfirm.status, 400);
  assert.equal(noConfirm.body.error.code, 'SCHEDULE_RECURRENCE_CONFIRM_REQUIRED');
  assert.equal(await count(), 1);
  assert.equal((await del(a, body.id, '?confirmRecurrence=false')).status, 400);
  assert.equal((await del(a, body.id, '?confirmRecurrence=true')).status, 204);
  assert.equal(await count(), 0);
  assert.equal((await app.pool.query('SELECT count(*)::int n FROM occurrence_completions')).rows[0].n, 0);
});

test('FR-01-3 비로그인 요청은 401이다', async () => {
  assert.equal((await post(undefined, base)).status, 401);
  assert.equal((await get(undefined, 1)).status, 401);
  assert.equal((await del(undefined, 1)).status, 401);
});

test('PR-25 다른 사용자의 일정 삭제는 거부되고 데이터가 그대로다', async () => {
  const a = await user('a@x.com');
  const b = await user('b@x.com');
  const { body } = await post(b, base);
  const r = await del(a, body.id);
  assert.equal(r.status, 404);
  assert.equal(await count(), 1);
  assert.equal((await get(b, body.id)).status, 200);
});

test('PR-33 일정 로그에 제목이 없다', async () => {
  const a = await user('a@x.com');
  await post(a, { ...base, title: '민감한제목' });
  assert.ok(app.logger.lines.some((l) => l.message === 'schedule.created'));
  assert.ok(!JSON.stringify(app.logger.lines).includes('민감한제목'));
});

// ---- BE-13 수정 ----
const put = (u, id, body, q = '') => app.request('PUT', `/api/v1/schedules/${id}${q}`, { token: u?.token, body });
const snapshot = async () => JSON.stringify((await app.pool.query('SELECT * FROM schedules ORDER BY id')).rows);

test('FR-05-1 수정 직후 단건 조회에 바뀐 값이 나오고 완료 여부는 유지된다', async () => {
  const a = await user('a@x.com');
  const work = await category(a, '업무');
  const id = (await post(a, base)).body.id;
  await app.pool.query('UPDATE schedules SET is_completed = true WHERE id = $1', [id]);
  const r = await put(a, id, { title: ' 새 제목 ', startDate: '2026-12-20', endDate: '2026-12-21', startTime: '09:00', endTime: '10:00', categoryId: work });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.title, r.body.startDate, r.body.endDate, r.body.startTime, r.body.endTime, r.body.category.name, r.body.isCompleted],
    ['새 제목', '2026-12-20', '2026-12-21', '09:00', '10:00', '업무', true]);
  assert.deepEqual((await get(a, id)).body, r.body);
});

test('FR-05-1 검증 위반 수정(시간 하나만, 종료가 빠름, 8일 매주)은 400이고 일정이 바뀌지 않는다', async () => {
  const a = await user('a@x.com');
  const id = (await post(a, base)).body.id;
  const before = await snapshot();
  const cases = [
    [{ ...base, startTime: '09:00' }, 'SCHEDULE_TIME_PAIR_REQUIRED'],
    [{ ...base, endDate: '2026-12-15' }, 'SCHEDULE_END_BEFORE_START'],
    [{ ...base, endDate: '2026-12-23', recurrence: 'weekly' }, 'SCHEDULE_OCCURRENCE_TOO_LONG'],
    [{ ...base, categoryId: 9999 }, 'SCHEDULE_CATEGORY_INVALID'],
    [{ ...base, title: '' }, 'REQUEST_VALIDATION_FAILED'],
  ];
  for (const [body, code] of cases) {
    const r = await put(a, id, body);
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, code);
  }
  assert.equal(await snapshot(), before);
});

test('FR-05-3 소유자가 아닌 사용자의 수정은 403(공유받음)·404(범위 밖)이고 DB가 그대로다', async () => {
  const a = await user('a@x.com');
  const b = await user('b@x.com');
  const c = await user('c@x.com');
  const id = (await post(a, base)).body.id;
  await insertShare(app.pool, { requesterId: b.id, ownerId: a.id, categoryIds: [1] });
  const before = await snapshot();
  const forbidden = await put(b, id, { ...base, title: '탈취' });
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.body.error.code, 'SCHEDULE_FORBIDDEN');
  assert.equal((await put(c, id, { ...base, title: '탈취' })).status, 404);
  assert.equal((await put(a, 99999, base)).status, 404);
  assert.equal((await put(null, id, base)).status, 401);
  assert.equal(await snapshot(), before);
});

test('FR-18-3 Q-03 반복 일정 수정은 확인이 있어야 하고 확인하면 모든 회차에 반영된다', async () => {
  const a = await user('a@x.com');
  const id = (await post(a, { ...base, startDate: '2026-12-14', endDate: '2026-12-14', recurrence: 'weekly' })).body.id;
  const body = { title: '변경', startDate: '2026-12-14', endDate: '2026-12-14', recurrence: 'weekly' };
  const before = await snapshot();
  const r = await put(a, id, body);
  assert.equal(r.status, 400);
  assert.equal(r.body.error.code, 'SCHEDULE_RECURRENCE_CONFIRM_REQUIRED');
  assert.equal(await snapshot(), before);
  const ok = await put(a, id, body, '?confirmRecurrence=true');
  assert.equal(ok.status, 200);
  assert.equal(ok.body.title, '변경');
});

test('Q-16 시작일자나 주기를 바꾸면 회차 완료 기록이 모두 지워지고 그 밖의 수정은 유지된다', async () => {
  const a = await user('a@x.com');
  const seed = { title: '주간', startDate: '2026-12-07', endDate: '2026-12-07', recurrence: 'weekly' };
  const id = (await post(a, seed)).body.id;
  const completions = async () => (await app.pool.query('SELECT count(*)::int n FROM occurrence_completions')).rows[0].n;
  const addCompletion = () => app.pool.query("INSERT INTO occurrence_completions (schedule_id, occurrence_start_date) VALUES ($1, '2026-12-07')", [id]);
  const q = '?confirmRecurrence=true';
  await addCompletion();
  assert.equal((await put(a, id, { ...seed, title: '제목만', startTime: '09:00', endTime: '10:00' }, q)).status, 200);
  assert.equal(await completions(), 1);
  assert.equal((await put(a, id, { ...seed, startDate: '2026-12-08', endDate: '2026-12-08' }, q)).status, 200);
  assert.equal(await completions(), 0);
  await addCompletion().catch(() => {});
  await app.pool.query("INSERT INTO occurrence_completions (schedule_id, occurrence_start_date) VALUES ($1, '2026-12-08') ON CONFLICT DO NOTHING", [id]);
  assert.equal((await put(a, id, { ...seed, startDate: '2026-12-08', endDate: '2026-12-08', recurrence: 'daily' }, q)).status, 200);
  assert.equal(await completions(), 0);
});

test('PR-13 수정 중 DB 오류가 나면 전체가 롤백된다(완료 기록 삭제 포함)', async () => {
  const a = await user('a@x.com');
  const seed = { title: '주간', startDate: '2026-12-07', endDate: '2026-12-07', recurrence: 'weekly' };
  const id = (await post(a, seed)).body.id;
  await app.pool.query("INSERT INTO occurrence_completions (schedule_id, occurrence_start_date) VALUES ($1, '2026-12-07')", [id]);
  await app.pool.query(`CREATE FUNCTION tmp_fail() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$ LANGUAGE plpgsql`);
  await app.pool.query('CREATE TRIGGER tmp_trg BEFORE DELETE ON occurrence_completions FOR EACH ROW EXECUTE FUNCTION tmp_fail()');
  try {
    const before = await snapshot();
    const r = await put(a, id, { ...seed, title: '변경', startDate: '2026-12-08', endDate: '2026-12-08' }, '?confirmRecurrence=true');
    assert.equal(r.status, 500);
    assert.equal(await snapshot(), before);
  } finally {
    await app.pool.query('DROP TRIGGER tmp_trg ON occurrence_completions');
    await app.pool.query('DROP FUNCTION tmp_fail()');
  }
});

test('PR-33 수정 로그에 제목이 없다', async () => {
  const a = await user('a@x.com');
  const id = (await post(a, base)).body.id;
  await put(a, id, { ...base, title: '비밀제목XYZ' });
  const logs = JSON.stringify(app.logger.lines);
  assert.ok(logs.includes('schedule.updated'));
  assert.ok(!logs.includes('비밀제목XYZ'));
});

test('보안 점검 #1 범위 밖 일자(1900-01-01 이전, 2100-12-31 이후)는 400이다', async () => {
  const a = await user('range@example.com');
  for (const startDate of ['0100-01-01', '2101-01-01']) {
    const r = await app.request('POST', '/api/v1/schedules', { token: a.token, body: { title: 'x', startDate, endDate: startDate, recurrence: 'daily' } });
    assert.equal(r.status, 400, startDate);
  }
});

test('Q-16 완료한 비반복 일정을 반복 일정으로 바꾸면 500이 아니라 완료가 해제된 채 수정된다', async () => {
  const a = await user('conv@example.com');
  const created = await post(a, { title: '변환', startDate: '2026-12-10', endDate: '2026-12-10' });
  assert.equal(created.status, 201);
  const id = created.body.id;
  assert.equal((await app.request('PUT', `/api/v1/schedules/${id}/completion`, { token: a.token })).status, 200);
  const r = await app.request('PUT', `/api/v1/schedules/${id}`, { token: a.token, body: {
    title: '변환', startDate: '2026-12-10', endDate: '2026-12-10', startTime: null, endTime: null,
    categoryId: created.body.category.id, recurrence: 'weekly', recurrenceEndDate: null } });
  assert.equal(r.status, 200);
  assert.equal(r.body.recurrence, 'weekly');
  assert.equal(r.body.isCompleted, false);
});
