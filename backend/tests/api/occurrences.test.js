// BE-18 캘린더 조회: 회차 전개 (FR-09, FR-10의 2번, FR-11의 1번, FR-18의 4~6번, FR-19의 1·3번, VR-09~VR-12, Q-04, Q-17)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';
import { createApi } from '../helpers/api.js';

let app;
let api;
before(async () => { app = await startTestApp(); api = createApi(app); });
after(() => app.close());
beforeEach(async () => { await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE'); app.logger.lines.length = 0; });

const occ = (u, query) => api.call('GET', `/api/v1/occurrences${query}`, u);
const DEC = '?from=2026-11-29&to=2027-01-09'; // 12월 월뷰(6주)
const starts = (r, title) => r.body.filter((o) => o.title === title).map((o) => o.occurrenceStartDate);

// SC-08 사전 조건
async function sc08() {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const work = await api.category(a, '업무');
  const bWork = await api.category(b, '업무');
  await api.share(a, b, [bWork]);
  await api.schedule(a, { title: '행사', categoryId: work, startDate: '2026-12-16', endDate: '2026-12-18' });
  await api.schedule(a, { title: '회의', startTime: '10:00', endTime: '11:00' });
  await api.schedule(a, { title: '종일' });
  await api.schedule(b, { title: 'B면담', categoryId: bWork, startTime: '14:00', endTime: '15:00' });
  return { a, b, work, bWork };
}

test('FR-09-1 여러 날 일정은 하나의 항목(시작·종료일자)으로 범위 안의 모든 날을 덮는다(SC-08-1)', async () => {
  const { a } = await sc08();
  const r = await occ(a, DEC);
  assert.equal(r.status, 200);
  const event = r.body.find((o) => o.title === '행사');
  assert.deepEqual([event.occurrenceStartDate, event.occurrenceEndDate, event.status, event.recurrence], ['2026-12-16', '2026-12-18', 'in_progress', 'none']);
  const partial = await occ(a, '?from=2026-12-17&to=2026-12-17'); // 일뷰(12/17)에도 걸친 일정이 나온다
  assert.deepEqual(partial.body.map((o) => o.title), ['행사']);
  assert.deepEqual((await occ(a, '?from=2026-11-01&to=2026-11-30')).body, []); // 이전 달
});

test('FR-10-2 시간이 있는 일정은 시간 값을, 종일 일정은 null을 돌려준다. FR-11-1 isOwn과 카테고리 이름으로 구분된다', async () => {
  const { a, b } = await sc08();
  const r = await occ(a, '?from=2026-12-16&to=2026-12-16');
  assert.deepEqual(r.body.map((o) => o.title), ['행사', '종일', '회의', 'B면담']); // 시작일자, 종일 먼저(같으면 id 순), 시작시간 순
  const meeting = r.body.find((o) => o.title === '회의');
  assert.deepEqual([meeting.startTime, meeting.endTime], ['10:00', '11:00']);
  const allDay = r.body.find((o) => o.title === '종일');
  assert.deepEqual([allDay.startTime, allDay.endTime, allDay.category.name], [null, null, '기본']);
  const shared = r.body.find((o) => o.title === 'B면담');
  assert.deepEqual([shared.isOwn, shared.owner.id, shared.category.name], [false, b.id, '업무']);
  assert.ok(r.body.filter((o) => o.title !== 'B면담').every((o) => o.isOwn && o.owner.id === a.id));
  assert.ok(!/color|#[0-9a-f]{6}/i.test(r.text)); // 색상값은 담지 않는다 (PR-03)
});

test('FR-09-2 사용자·카테고리 선택이 목록과 같은 기준이다(SC-08-3)', async () => {
  const { a, b, work, bWork } = await sc08();
  assert.ok(!(await occ(a, `${DEC}&ownerIds=${a.id}`)).text.includes('B면담'));
  const onlyWork = await occ(a, `${DEC}&categoryIds=${work},${bWork}`);
  assert.deepEqual(onlyWork.body.map((o) => o.title), ['행사', 'B면담']);
  assert.deepEqual((await occ(a, `${DEC}&ownerIds=`)).body, []); // FR-07-3
  assert.deepEqual((await occ(a, `${DEC}&ownerIds=${b.id}&categoryIds=${work}`)).body, []); // AND
  const listed = (await api.call('GET', `/api/v1/schedules?ownerIds=${b.id}`, a)).body.map((s) => s.id);
  const cal = (await occ(a, `${DEC}&ownerIds=${b.id}`)).body.map((o) => o.scheduleId);
  assert.deepEqual(cal, listed);
});

test('FR-19-1 매주 반복의 범위 안 모든 회차가 나오고 FR-19-3 회차별 완료 여부가 다르다(SC-11-1)', async () => {
  const a = await api.user('a@x.com');
  const w = await api.schedule(a, { title: '주간', startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' });
  await api.call('PUT', `/api/v1/schedules/${w.id}/occurrences/2026-12-09/completion`, a);
  const r = await occ(a, '?from=2026-12-01&to=2026-12-31');
  assert.deepEqual(starts(r, '주간'), ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23', '2026-12-30']);
  assert.deepEqual(r.body.map((o) => [o.isCompleted, o.status]),
    [[false, 'overdue'], [true, 'completed'], [false, 'in_progress'], [false, 'not_started'], [false, 'not_started']]);
  assert.equal((await api.call('GET', '/api/v1/schedules', a)).body.length, 1); // 목록은 한 건 (VR-07)
});

test('FR-18-5 1월 31일 매월 반복은 평년 2월에 28일, 30일까지인 달에 30일에 나온다', async () => {
  const a = await api.user('a@x.com');
  await api.schedule(a, { title: '월말', startDate: '2027-01-31', endDate: '2027-01-31', recurrence: 'monthly' });
  const r = await occ(a, '?from=2027-01-01&to=2027-06-30');
  assert.deepEqual(starts(r, '월말'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30']);
});

test('Q-04 반복 종료일 뒤 회차는 나오지 않고 종료일 당일 회차는 포함된다(FR-18-4, SC-10-2, Q-17)', async () => {
  const a = await api.user('a@x.com');
  await api.schedule(a, { title: '한정', startDate: '2026-12-16', endDate: '2026-12-16', recurrence: 'weekly', recurrenceEndDate: '2026-12-30' });
  await api.schedule(a, { title: '여러날', startDate: '2026-12-16', endDate: '2026-12-18', recurrence: 'weekly', recurrenceEndDate: '2026-12-23' });
  const r = await occ(a, '?from=2026-12-01&to=2027-01-31');
  assert.deepEqual(starts(r, '한정'), ['2026-12-16', '2026-12-23', '2026-12-30']);
  const multi = r.body.filter((o) => o.title === '여러날');
  assert.deepEqual(multi.map((o) => [o.occurrenceStartDate, o.occurrenceEndDate]), [['2026-12-16', '2026-12-18'], ['2026-12-23', '2026-12-25']]);
  const tail = await occ(a, '?from=2026-12-25&to=2026-12-25'); // 종료일 안에 시작한 회차는 끝까지 (Q-17)
  assert.deepEqual(tail.body.map((o) => o.title), ['여러날']);
});

test('FR-18-6 반복 없음은 한 번만 나오고 매일 반복은 날마다 나온다', async () => {
  const a = await api.user('a@x.com');
  await api.schedule(a, { title: '한번', startDate: '2026-12-10', endDate: '2026-12-10' });
  await api.schedule(a, { title: '매일', startDate: '2026-12-30', endDate: '2026-12-30', recurrence: 'daily' });
  const r = await occ(a, '?from=2026-12-01&to=2027-01-02');
  assert.deepEqual(starts(r, '한번'), ['2026-12-10']);
  assert.deepEqual(starts(r, '매일'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
});

test('FR-15-1 승인되지 않은 카테고리와 공유되지 않은 사용자의 일정은 캘린더 응답에 없다', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const c = await api.user('c@x.com');
  const priv = await api.category(b, '개인');
  await api.share(a, b, [await api.defaultCategoryId(b)]);
  await api.schedule(b, { title: 'B비밀', categoryId: priv });
  await api.schedule(c, { title: 'C비밀' });
  const r = await occ(a, `${DEC}&ownerIds=${b.id},${c.id}&categoryIds=${priv}`);
  assert.deepEqual(r.body, []);
  const all = await occ(a, DEC);
  assert.ok(!all.text.includes('B비밀') && !all.text.includes('C비밀') && !all.text.includes('개인'));
});

test('PR-31 from·to가 없거나 순서가 틀리거나 366일을 넘으면 400, 비로그인은 401', async () => {
  const a = await api.user('a@x.com');
  for (const q of ['', '?from=2026-12-01', '?to=2026-12-01', '?from=2026-12-02&to=2026-12-01', '?from=2026-01-01&to=2027-01-02', '?from=x&to=y']) {
    const r = await occ(a, q);
    assert.deepEqual([r.status, r.body.error.code], [400, 'REQUEST_VALIDATION_FAILED'], q);
  }
  assert.equal((await occ(a, '?from=2026-01-01&to=2027-01-01')).status, 200); // 366일
  assert.equal((await occ(null, DEC)).status, 401);
});
