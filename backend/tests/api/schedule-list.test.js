// BE-17 일정 목록 조회: 필터·정렬·반복 (FR-07, FR-08, FR-19의 1·2·4번, VR-04~VR-08, Q-01, Q-02, Q-09, PR-11, PR-12)
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';
import { createApi } from '../helpers/api.js';

let app;
let api;
before(async () => { app = await startTestApp(); api = createApi(app); });
after(() => app.close());
beforeEach(async () => { await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE'); app.logger.lines.length = 0; });

const list = (u, query = '') => api.call('GET', `/api/v1/schedules${query}`, u);
const titles = (r) => r.body.map((s) => s.title);

// SC-07 사전 조건: A가 B, C의 일정을 공유받는다. A와 B 모두 '업무'가 있다
async function sc07() {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const c = await api.user('c@x.com');
  const aWork = await api.category(a, '업무');
  const bWork = await api.category(b, '업무');
  const bPrivate = await api.category(b, '개인');
  const cDefault = await api.defaultCategoryId(c);
  await api.share(a, b, [bWork, await api.defaultCategoryId(b)]);
  await api.share(a, c, [cDefault]);
  await api.schedule(a, { title: 'A업무', categoryId: aWork, startDate: '2026-12-12', endDate: '2026-12-15' }); // 기한 경과
  await api.schedule(a, { title: 'A기본', startDate: '2026-12-13', endDate: '2026-12-13' }); // 기한 경과
  await api.schedule(b, { title: 'B업무', categoryId: bWork, startDate: '2026-12-10', endDate: '2026-12-11', startTime: '09:00', endTime: '10:00' }); // 기한 경과
  await api.schedule(b, { title: 'B개인', categoryId: bPrivate, startDate: '2026-12-16', endDate: '2026-12-16' }); // 승인 안 됨
  await api.schedule(b, { title: 'B기본', startDate: '2026-12-20', endDate: '2026-12-21' }); // 시작 전
  await api.schedule(c, { title: 'C기본', startDate: '2026-12-16', endDate: '2026-12-17' }); // 진행 중
  return { a, b, c, aWork, bWork, bPrivate, cDefault };
}

test('FR-07-1 처음(선택 생략)에는 조회 범위의 모든 사용자 일정이 시작일시 오름차순으로 나온다(FR-08-1, SC-07-1)', async () => {
  const { a } = await sc07();
  const r = await list(a);
  assert.equal(r.status, 200);
  assert.deepEqual(titles(r), ['B업무', 'A업무', 'A기본', 'C기본', 'B기본']);
  assert.ok(!r.text.includes('B개인')); // FR-15-1
  const bWork = r.body.find((s) => s.title === 'B업무');
  assert.deepEqual([bWork.isOwn, bWork.owner.email, bWork.category.name, bWork.status], [false, 'b@x.com', '업무', 'overdue']);
});

test('FR-07-1 사용자 C를 해제하면 C의 일정만 사라진다(SC-07-2)', async () => {
  const { a, b } = await sc07();
  const r = await list(a, `?ownerIds=${a.id},${b.id}`);
  assert.deepEqual(titles(r), ['B업무', 'A업무', 'A기본', 'B기본']);
});

test('FR-07-2 B의 \'업무\'만 해제하면 A의 \'업무\'는 남고 B의 \'업무\' 일정만 사라진다(FR-07-4, SC-07-3)', async () => {
  const { a, b, c, aWork, cDefault } = await sc07();
  const cats = (await api.call('GET', '/api/v1/visible-categories', a)).body.flatMap((o) => o.categories.map((x) => x.id));
  const bWorkId = (await api.call('GET', '/api/v1/visible-categories', a)).body.find((o) => o.owner.id === b.id)
    .categories.find((x) => x.name === '업무').id;
  const r = await list(a, `?ownerIds=${a.id},${b.id},${c.id}&categoryIds=${cats.filter((id) => id !== bWorkId).join(',')}`);
  assert.deepEqual(titles(r), ['A업무', 'A기본', 'C기본', 'B기본']);
  assert.ok(cats.includes(aWork) && cats.includes(cDefault));
});

test('FR-07-3 사용자나 카테고리를 하나도 선택하지 않으면 결과가 없다', async () => {
  const { a } = await sc07();
  for (const q of ['?ownerIds=', '?categoryIds=', '?ownerIds=&categoryIds=']) {
    const r = await list(a, q);
    assert.deepEqual([r.status, r.body], [200, []], q);
  }
});

test('FR-07-5 진행 중과 기한 경과를 함께 고르면 OR이고 기간을 더하면 AND다(SC-07-4~5)', async () => {
  const { a } = await sc07();
  const or = await list(a, '?statuses=in_progress,overdue');
  assert.deepEqual(titles(or), ['B업무', 'A업무', 'A기본', 'C기본']);
  assert.deepEqual(titles(await list(a, '?statuses=not_started')), ['B기본']);
  const and = await list(a, '?statuses=in_progress,overdue&from=2026-12-10&to=2026-12-12');
  assert.deepEqual(titles(and), ['B업무', 'A업무']);
  assert.deepEqual(titles(await list(a, '?statuses=in_progress&statuses=overdue')), titles(or)); // 반복 키도 허용
});

test('FR-07-6 기간 12/10~12에서 12/12~15 일정은 나오고 12/13 시작은 나오지 않는다', async () => {
  const { a } = await sc07();
  const r = await list(a, '?from=2026-12-10&to=2026-12-12');
  assert.ok(titles(r).includes('A업무'));
  assert.ok(!titles(r).includes('A기본'));
});

test('FR-08-2 종료일시로 바꿔도 필터가 유지되고 허용 목록 밖 정렬 값은 400이다(SC-07-6)', async () => {
  const { a, b } = await sc07();
  const byEnd = await list(a, `?ownerIds=${a.id},${b.id}&statuses=in_progress,overdue,not_started&sort=end`);
  assert.deepEqual(titles(byEnd), ['B업무', 'A기본', 'A업무', 'B기본']);
  const byStart = await list(a, `?ownerIds=${a.id},${b.id}&statuses=in_progress,overdue,not_started&sort=start`);
  assert.deepEqual(titles(byStart), ['B업무', 'A업무', 'A기본', 'B기본']);
  for (const q of ['?sort=title', '?sort=start;DROP', '?sort=start&sort=end']) {
    const r = await list(a, q);
    assert.deepEqual([r.status, r.body.error.code], [400, 'REQUEST_VALIDATION_FAILED'], q);
  }
});

test('FR-08-1 같은 날에는 종일 일정이 먼저이고 시간 순, 종료 정렬에서는 종일 일정이 그날 끝으로 간다', async () => {
  const a = await api.user('a@x.com');
  await api.schedule(a, { title: '오후', startTime: '14:00', endTime: '15:00' });
  await api.schedule(a, { title: '종일' });
  await api.schedule(a, { title: '오전', startTime: '09:00', endTime: '10:00' });
  assert.deepEqual(titles(await list(a)), ['종일', '오전', '오후']);
  assert.deepEqual(titles(await list(a, '?sort=end')), ['오전', '오후', '종일']);
});

test('FR-19-1 매주 반복은 목록에 한 건이고 FR-19-4 상태는 최근 회차 기준이며 기한 경과 필터에도 나온다(SC-11-2·5·6)', async () => {
  const a = await api.user('a@x.com');
  const w = await api.schedule(a, { title: '주간', startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' });
  await api.call('PUT', `/api/v1/schedules/${w.id}/occurrences/2026-12-09/completion`, a);
  const all = await list(a);
  assert.equal(all.body.length, 1);
  assert.deepEqual([all.body[0].status, all.body[0].hasOverdueOccurrence, all.body[0].recurrence], ['in_progress', true, 'weekly']);
  assert.deepEqual(titles(await list(a, '?statuses=overdue')), ['주간']);
  assert.deepEqual(titles(await list(a, '?statuses=in_progress')), ['주간']);
  assert.deepEqual(titles(await list(a, '?statuses=completed,not_started')), []);
  await api.call('PUT', `/api/v1/schedules/${w.id}/occurrences/2026-12-02/completion`, a);
  assert.deepEqual(titles(await list(a, '?statuses=overdue')), []); // 지난 회차를 모두 완료
});

test('FR-19-5 목록의 반복 일정은 회차 완료 여부를 싣지 않고(isCompleted=false) 회차 완료는 회차 경로로만 바뀐다(Q-14)', async () => {
  const a = await api.user('a@x.com');
  const w = await api.schedule(a, { title: '주간', startDate: '2026-12-16', endDate: '2026-12-16', recurrence: 'weekly' });
  await api.call('PUT', `/api/v1/schedules/${w.id}/occurrences/2026-12-16/completion`, a);
  const [row] = (await list(a)).body;
  assert.deepEqual([row.isCompleted, row.status], [false, 'completed']); // 상태만 표시
  const r = await api.call('PUT', `/api/v1/schedules/${w.id}/completion`, a); // 일정 단위 완료는 거부
  assert.deepEqual([r.status, r.body.error.code], [400, 'SCHEDULE_RECURRING']);
});

test('FR-19-2 기간 12/10~12에는 매주(12/2 시작) 일정이 없고 12/8~10에는 한 건으로 나온다(SC-11-3)', async () => {
  const a = await api.user('a@x.com');
  await api.schedule(a, { title: '주간', startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' });
  await api.schedule(a, { title: '종료됨', startDate: '2026-11-01', endDate: '2026-11-01', recurrence: 'daily', recurrenceEndDate: '2026-11-30' });
  assert.deepEqual(titles(await list(a, '?from=2026-12-10&to=2026-12-12')), []);
  assert.deepEqual(titles(await list(a, '?from=2026-12-08&to=2026-12-10')), ['주간']);
  assert.deepEqual(titles(await list(a, '?from=2026-11-30&to=2026-11-30')), ['종료됨']); // Q-17 종료일 당일 회차
});

test('PR-11 범위 밖 사용자·카테고리 id를 보내도 오류 없이 빠지고 응답에 그 데이터가 없다(FR-15-1)', async () => {
  const { a, b, bPrivate } = await sc07();
  const d = await api.user('d@x.com');
  const dDefault = await api.defaultCategoryId(d);
  await api.schedule(d, { title: 'D비밀' });
  const r = await list(a, `?ownerIds=${a.id},${b.id},${d.id},99999&categoryIds=${bPrivate},${dDefault}`);
  assert.deepEqual([r.status, r.body], [200, []]);
  const all = await list(a, `?ownerIds=${d.id}`);
  assert.deepEqual(all.body, []);
  assert.ok(!all.text.includes('D비밀'));
  assert.ok(!(await list(b)).text.includes('A업무')); // FR-15-4 단방향
});

test('FR-05-1 수정과 FR-05-2 삭제가 목록에 바로 반영되고 요청자의 목록에서도 사라진다(SC-05)', async () => {
  const a = await api.user('a@x.com');
  const b = await api.user('b@x.com');
  const work = await api.category(b, '업무');
  await api.share(a, b, [work]);
  const s = await api.schedule(b, { title: '원래', categoryId: work });
  await api.call('PUT', `/api/v1/schedules/${s.id}`, b, { title: '바뀜', startDate: s.startDate, endDate: '2026-12-20', categoryId: work });
  const seen = (await list(a)).body.find((x) => x.id === s.id);
  assert.deepEqual([seen.title, seen.endDate], ['바뀜', '2026-12-20']); // FR-15-2
  await api.call('DELETE', `/api/v1/schedules/${s.id}`, b);
  assert.deepEqual((await list(a)).body, []);
  assert.deepEqual((await list(b)).body, []);
});

test('PR-31 형식이 틀린 쿼리는 400 REQUEST_VALIDATION_FAILED', async () => {
  const a = await api.user('a@x.com');
  for (const q of ['?statuses=done', '?from=2026-12-10', '?to=2026-12-10', '?from=2026-12-12&to=2026-12-10', '?from=2026-02-30&to=2026-03-01',
    '?ownerIds=abc', '?categoryIds=1,,2', '?ownerIds=-1', '?from=2026-12-10&from=2026-12-11&to=2026-12-12']) {
    const r = await list(a, q);
    assert.deepEqual([r.status, r.body.error.code], [400, 'REQUEST_VALIDATION_FAILED'], q);
  }
  assert.equal((await list(null)).status, 401);
});

test('PR-33 목록 로그에 제목이 없다', async () => {
  const a = await api.user('a@x.com');
  await api.schedule(a, { title: '로그 금지 제목' });
  await list(a);
  const line = app.logger.lines.find((l) => l.message === 'schedule.listed');
  assert.deepEqual([line.userId, line.resultCount], [a.id, 1]);
  assert.ok(!JSON.stringify(app.logger.lines).includes('로그 금지 제목'));
});
