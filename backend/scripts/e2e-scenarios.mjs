// 사용자 시나리오(docs/3-user-scenario.md) 기반 백엔드 API 종합 테스트
// 실행: npm run test:e2e   →  콘솔 요약 + reports/e2e-report.md
// 테스트 DB를 초기화하고 앱을 실제 HTTP로 띄워 시나리오 순서대로 호출한다. 기준 시각은 2026-12-16(한국) 고정.
// 공유 상태는 공유 요청·승인 API로 만든다. API로 확인할 수 없는 단계(반응형 화면)는 SKIP으로 보고한다.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';
import { startTestApp, TEST_JWT_SECRET } from '../tests/helpers/test-app.js';

const PW = 's3cret-pass';
const results = []; // { sc, title, steps: [{ name, status, detail, ref }] }
let current;

function scenario(sc, title) { current = { sc, title, steps: [] }; results.push(current); }
async function step(name, fn, ref = '') {
  try { await fn(); current.steps.push({ name, status: 'PASS', ref }); }
  catch (e) { current.steps.push({ name, status: 'FAIL', ref, detail: String(e.message).split('\n').slice(0, 3).join(' | ') }); }
}
const skip = (name, need, ref = '') => current.steps.push({ name, status: 'SKIP', ref, detail: `미구현: ${need}` });

const app = await startTestApp({ CORS_ALLOWED_ORIGINS: 'http://localhost:5173' });
const api = (method, path, token, body, headers) => app.request(method, path, { token, body: body ?? undefined, headers });
const codeOf = (r) => r.body?.error?.code;

const signUp = (email) => api('POST', '/api/v1/auth/signup', null, { email, password: PW });
const login = (email) => api('POST', '/api/v1/auth/login', null, { email, password: PW });
async function newUser(email) {
  const s = await signUp(email); const l = await login(email);
  return { id: s.body.id, email, token: l.body.accessToken, refresh: l.body.refreshToken };
}
const categories = (u) => api('GET', '/api/v1/categories', u.token);
const addCategory = (u, name) => api('POST', '/api/v1/categories', u.token, { name });
const addSchedule = (u, body) => api('POST', '/api/v1/schedules', u.token, { title: '일정', startDate: '2026-12-18', endDate: '2026-12-18', ...body });
const dbCount = async (table) => (await app.pool.query(`SELECT count(*)::int n FROM ${table}`)).rows[0].n;
// 거부 요청 전후 비교용: 일정, 카테고리, 회차 완료, 공유 요청·공유·공유 카테고리
const SNAPSHOT_TABLES = ['schedules', 'categories', 'occurrence_completions', 'share_requests', 'shares', 'shared_categories'];
const snapshot = async () => JSON.stringify(await Promise.all(SNAPSHOT_TABLES.map(async (t) => (await app.pool.query(`SELECT * FROM ${t} ORDER BY 1, 2`)).rows)));
const forge = (claims, secret, opts) => jwt.sign(claims, secret, { algorithm: 'HS256', ...opts });
const defaultCategoryId = async (u) => (await categories(u)).body.find((c) => c.isDefault).id;
const requestShare = (requester, owner, reason = '일정 공유 부탁드립니다') => api('POST', '/api/v1/share-requests', requester.token, { ownerEmail: owner.email, reason });
const decide = (u, id, verb, body) => api('POST', `/api/v1/share-requests/${id}/${verb}`, u.token, body);
// requester가 owner의 categoryIds를 공유받는다(공유 요청 → 승인 API)
async function shareVia(requester, owner, categoryIds) {
  const r = await requestShare(requester, owner); assert.equal(r.status, 201, r.text);
  const ok = await decide(owner, r.body.id, 'approve', { categoryIds }); assert.equal(ok.status, 201, ok.text);
  return ok.body;
}
const listOf = (u, query = '') => api('GET', `/api/v1/schedules${query}`, u.token);
const calendarOf = (u, query = '?from=2026-11-29&to=2027-01-09') => api('GET', `/api/v1/occurrences${query}`, u.token);
const titles = (r) => r.body.map((x) => x.title);
const move = (u, id, body, q = '') => api('POST', `/api/v1/schedules/${id}/move${q}`, u.token, body);
const sharesOf = (u, role) => api('GET', `/api/v1/shares?role=${role}`, u.token);

try {
  // ---------------------------------------------------------------- SC-01
  scenario('SC-01', '가입과 첫 로그인');
  const a = {};
  await step('가입이 완료된다(201)', async () => { const r = await signUp('a@x.com'); assert.equal(r.status, 201); a.id = r.body.id; }, 'FR-01-1');
  await step('이미 가입된 이메일은 거부한다(대소문자·공백 무시)', async () => {
    assert.equal((await signUp(' A@X.com ')).status, 409);
  }, 'FR-01-2, Q-18');
  await step('로그인하면 액세스·리프레시 토큰을 받는다', async () => {
    const r = await login('a@x.com'); assert.equal(r.status, 200);
    assert.ok(r.body.accessToken && r.body.refreshToken);
    Object.assign(a, { token: r.body.accessToken, refresh: r.body.refreshToken });
  }, 'FR-01-6');
  await step("카테고리 목록에 '기본'이 이미 있다", async () => {
    const r = await categories(a); assert.equal(r.status, 200);
    assert.ok(r.body.some((c) => c.name === '기본' && c.isDefault));
  }, 'BR-03');
  await step('응답에 비밀번호·해시가 없다', async () => {
    assert.ok(!/password|hash/i.test((await signUp('leak@x.com')).text));
  }, 'NFR-03');

  // ---------------------------------------------------------------- SC-02
  scenario('SC-02', '로그인 실패, 비로그인 접근, 토큰 갱신, 로그아웃');
  await step('잘못된 비밀번호·없는 이메일은 같은 401로 거부한다', async () => {
    const wrong = await api('POST', '/api/v1/auth/login', null, { email: 'a@x.com', password: 'wrong-pass-1' });
    const none = await api('POST', '/api/v1/auth/login', null, { email: 'none@x.com', password: 'wrong-pass-1' });
    assert.equal(wrong.status, 401); assert.equal(none.status, 401); assert.equal(codeOf(wrong), codeOf(none));
  }, 'FR-01-2');
  await step('비로그인으로 일정·카테고리·공유 경로에 접근하면 401', async () => {
    for (const [m, p] of [['GET', '/api/v1/categories'], ['POST', '/api/v1/schedules'], ['GET', '/api/v1/schedules/1'], ['GET', '/api/v1/share-requests']]) {
      assert.equal((await api(m, p)).status, 401, `${m} ${p}`);
    }
  }, 'FR-01-3');
  const dev1 = await login('a@x.com'); const dev2 = await login('a@x.com');
  await step('액세스 토큰이 만료돼도 리프레시 토큰으로 갱신해 계속 쓴다', async () => {
    const sid = jwt.decode(dev1.body.accessToken).sid;
    const expired = forge({ sub: String(a.id), sid }, TEST_JWT_SECRET, { expiresIn: -10 });
    assert.equal((await categories({ token: expired })).status, 401);
    const r = await api('POST', '/api/v1/auth/refresh', null, { refreshToken: dev1.body.refreshToken });
    assert.equal(r.status, 200); dev1.fresh = r.body;
    assert.equal((await categories({ token: r.body.accessToken })).status, 200);
  }, 'FR-01-5');
  await step('교체된 리프레시 토큰을 다시 쓰면 거부하고 세션을 폐기한다', async () => {
    assert.equal((await api('POST', '/api/v1/auth/refresh', null, { refreshToken: dev1.body.refreshToken })).status, 401);
    assert.equal((await api('POST', '/api/v1/auth/refresh', null, { refreshToken: dev1.fresh.refreshToken })).status, 401);
    assert.equal((await categories({ token: dev1.fresh.accessToken })).status, 401);
  }, 'FR-01-9, SC-17-10');
  await step('한 기기에서 로그아웃하면 그 기기의 액세스 토큰이 즉시 거부되고 다른 기기는 유지된다', async () => {
    assert.equal((await api('POST', '/api/v1/auth/logout', null, { refreshToken: dev2.body.refreshToken })).status, 204);
    assert.equal((await categories({ token: dev2.body.accessToken })).status, 401);
    assert.equal((await categories(a)).status, 200);
  }, 'FR-01-7~8');
  await step('이미 폐기된 세션·알 수 없는 토큰으로 다시 로그아웃해도 204(멱등)', async () => {
    assert.equal((await api('POST', '/api/v1/auth/logout', null, { refreshToken: dev2.body.refreshToken })).status, 204);
    assert.equal((await api('POST', '/api/v1/auth/logout', null, { refreshToken: 'unknown-token' })).status, 204);
  }, 'Q-15');
  await step('액세스 토큰 없이(만료 상태) 로그아웃이 된다', async () => {
    const l = await login('a@x.com');
    assert.equal((await api('POST', '/api/v1/auth/logout', null, { refreshToken: l.body.refreshToken })).status, 204);
  }, 'Q-15');

  // ---------------------------------------------------------------- SC-03
  scenario('SC-03', '카테고리 추가, 이름 수정, 삭제');
  const b = await newUser('b@x.com');
  await addCategory(b, '업무');
  let work;
  await step("'업무'를 추가하면 목록에 나온다. 다른 사용자가 같은 이름을 써도 허용한다", async () => {
    const r = await addCategory(a, '업무'); assert.equal(r.status, 201); work = r.body.id;
    assert.ok((await categories(a)).body.some((c) => c.id === work));
  }, 'FR-02-1');
  await step('자신의 중복 이름은 409로 거부한다', async () => { assert.equal((await addCategory(a, '업무')).status, 409); }, 'FR-02-2');
  await step('다른 사용자의 목록에는 보이지 않는다', async () => {
    assert.ok(!(await categories(b)).body.some((c) => c.id === work));
  }, 'FR-02-3');
  await step("일정 2개를 등록한 뒤 '회사'로 이름을 바꾸면 일정에 '회사'가 표시된다", async () => {
    const s1 = await addSchedule(a, { categoryId: work }); const s2 = await addSchedule(a, { categoryId: work });
    const r = await api('PATCH', `/api/v1/categories/${work}`, a.token, { name: '회사' }); assert.equal(r.status, 200);
    for (const s of [s1, s2]) assert.equal((await api('GET', `/api/v1/schedules/${s.body.id}`, a.token)).body.category.name, '회사');
  }, 'FR-03-1, Q-08');
  await step("'기본'의 이름 수정은 거부한다", async () => {
    const def = (await categories(a)).body.find((c) => c.isDefault);
    assert.ok([400, 403, 409].includes((await api('PATCH', `/api/v1/categories/${def.id}`, a.token, { name: '개인' })).status));
  }, 'FR-03-3');
  await step('다른 사용자의 카테고리 수정은 404(존재를 드러내지 않음)', async () => {
    assert.equal((await api('PATCH', `/api/v1/categories/${work}`, b.token, { name: '탈취' })).status, 404);
  }, 'PR-32');
  await step("'회사'를 삭제하면 일정 2개가 '기본'으로 옮겨지고 일정 수는 줄지 않는다", async () => {
    const before = await dbCount('schedules');
    const ids = (await listOf(a, `?categoryIds=${work}`)).body.map((s) => s.id);
    assert.equal(ids.length, 2);
    assert.equal((await api('DELETE', `/api/v1/categories/${work}`, a.token)).status, 204);
    assert.equal(await dbCount('schedules'), before);
    for (const id of ids) assert.equal((await api('GET', `/api/v1/schedules/${id}`, a.token)).body.category.name, '기본');
    assert.ok(!(await categories(a)).body.some((c) => c.id === work));
  }, 'FR-03-2, Q-08');
  await step("'기본'의 삭제는 거부한다", async () => {
    const r = await api('DELETE', `/api/v1/categories/${await defaultCategoryId(a)}`, a.token);
    assert.equal(r.status, 400); assert.equal(codeOf(r), 'CATEGORY_DEFAULT_IMMUTABLE');
  }, 'FR-03-3');
  const o3 = await newUser('owner3@x.com'); const r3 = await newUser('req3@x.com');
  const o3Temp = (await addCategory(o3, '임시')).body.id; const o3Team = (await addCategory(o3, '팀')).body.id; const o3Work = (await addCategory(o3, '업무')).body.id;
  await addSchedule(o3, { title: '임시 일정', categoryId: o3Temp });
  await shareVia(r3, o3, [await defaultCategoryId(o3), o3Team]);
  await step("'기본'이 공유 중일 때(화면이 경고 후 확인) 삭제하면 일정이 공유된 '기본'으로 옮겨져 요청자에게 보인다", async () => {
    assert.ok(!titles(await listOf(r3)).includes('임시 일정'));
    assert.equal((await api('DELETE', `/api/v1/categories/${o3Temp}`, o3.token)).status, 204);
    assert.ok(titles(await listOf(r3)).includes('임시 일정'));
  }, 'FR-03-4, Q-08, U-09');
  await step('공유 중인 카테고리 삭제는 409, 어떤 공유의 마지막 카테고리이면 공유 중단 안내 코드로 거부한다', async () => {
    const before = await snapshot();
    const shared = await api('DELETE', `/api/v1/categories/${o3Team}`, o3.token);
    assert.equal(shared.status, 409); assert.equal(codeOf(shared), 'CATEGORY_SHARED'); assert.equal(await snapshot(), before);
    const r3b = await newUser('req3b@x.com'); await shareVia(r3b, o3, [o3Work]);
    const snap = await snapshot();
    const last = await api('DELETE', `/api/v1/categories/${o3Work}`, o3.token);
    assert.equal(last.status, 409); assert.equal(codeOf(last), 'CATEGORY_SHARED_LAST'); assert.equal(await snapshot(), snap);
  }, 'FR-03-5, Q-12');
  await step('다른 사용자의 카테고리 삭제는 404', async () => {
    const before = await snapshot();
    assert.equal((await api('DELETE', `/api/v1/categories/${o3Work}`, a.token)).status, 404);
    assert.equal(await snapshot(), before);
  }, 'PR-25');
  work = (await addCategory(a, '업무')).body.id; // 이후 시나리오용으로 A의 '업무'를 다시 만든다

  // ---------------------------------------------------------------- SC-04
  scenario('SC-04', '일정 등록');
  await step("시간·카테고리를 비우면 '기본' 종일 일정이 된다", async () => {
    const r = await addSchedule(a, { title: '종일' }); assert.equal(r.status, 201);
    assert.deepEqual([r.body.category.name, r.body.startTime, r.body.endTime], ['기본', null, null]);
  }, 'FR-04-1~2');
  await step('12/19 10:00~11:00 업무 일정이 시간 일정으로 나타난다', async () => {
    const r = await addSchedule(a, { startDate: '2026-12-19', endDate: '2026-12-19', startTime: '10:00', endTime: '11:00', categoryId: work });
    assert.equal(r.status, 201); assert.deepEqual([r.body.startTime, r.body.endTime], ['10:00', '11:00']);
  }, 'FR-04-1');
  await step('시작시간·종료시간 중 하나만 입력하면 400', async () => {
    assert.equal((await addSchedule(a, { startTime: '10:00' })).status, 400);
  }, 'FR-04-3');
  await step('종료일자가 빠르거나 같은 날 종료시간이 빠르면 400', async () => {
    assert.equal((await addSchedule(a, { endDate: '2026-12-17' })).status, 400);
    assert.equal((await addSchedule(a, { startTime: '11:00', endTime: '10:00' })).status, 400);
  }, 'FR-04-4');
  await step('시작과 종료가 같으면(10:00~10:00) 허용한다', async () => {
    assert.equal((await addSchedule(a, { startTime: '10:00', endTime: '10:00' })).status, 201);
  }, 'BR-06');
  await step('제목 누락·잘못된 날짜 형식·존재하지 않는 날짜는 400, 다른 사용자 카테고리는 거부', async () => {
    assert.equal((await addSchedule(a, { title: '' })).status, 400);
    assert.equal((await addSchedule(a, { startDate: '2026/12/18' })).status, 400);
    assert.equal((await addSchedule(a, { startDate: '2026-02-30', endDate: '2026-02-30' })).status, 400);
    const bCategory = (await categories(b)).body.find((c) => !c.isDefault);
    assert.equal((await addSchedule(a, { categoryId: bCategory.id })).status, 400);
  }, 'FR-04, PR-10');

  // ---------------------------------------------------------------- SC-05
  scenario('SC-05', '일정 조회, 수정, 삭제 (B 소유, A에게 공유 중)');
  const bWork = (await categories(b)).body.find((c) => c.name === '업무').id;
  const bPrivate = (await addCategory(b, '개인')).body.id;
  const abShare = await shareVia(a, b, [bWork]); // A가 요청하고 B가 '업무'만 골라 승인한다
  const bSch = (await addSchedule(b, { title: 'B 일정', categoryId: bWork })).body;
  const bHidden = (await addSchedule(b, { title: 'B 비공개', categoryId: bPrivate })).body;
  const asInput = (s, extra) => ({ title: s.title, startDate: s.startDate, endDate: s.endDate, startTime: s.startTime, endTime: s.endTime, recurrence: s.recurrence, recurrenceEndDate: s.recurrenceEndDate, categoryId: s.category.id, ...extra });
  await step('소유자가 종료일자를 바꾸면 조회에 바로 반영된다', async () => {
    const r = await api('PUT', `/api/v1/schedules/${bSch.id}`, b.token, asInput(bSch, { endDate: '2026-12-20' }));
    assert.equal(r.status, 200); assert.equal((await api('GET', `/api/v1/schedules/${bSch.id}`, b.token)).body.endDate, '2026-12-20');
  }, 'FR-05-1');
  await step('조건 위반 수정은 400이고 일정이 바뀌지 않는다', async () => {
    const before = await snapshot();
    assert.equal((await api('PUT', `/api/v1/schedules/${bSch.id}`, b.token, asInput(bSch, { startTime: '09:00', endTime: null }))).status, 400);
    assert.equal((await api('PUT', `/api/v1/schedules/${bSch.id}`, b.token, asInput(bSch, { endDate: '2026-12-01' }))).status, 400);
    assert.equal(await snapshot(), before);
  }, 'FR-04-3~4');
  await step('공유받은 A는 열람만 가능(isOwn=false)하고 수정·삭제는 403', async () => {
    const g = await api('GET', `/api/v1/schedules/${bSch.id}`, a.token); assert.equal(g.status, 200); assert.equal(g.body.isOwn, false);
    const before = await snapshot();
    assert.equal((await api('PUT', `/api/v1/schedules/${bSch.id}`, a.token, asInput(bSch, { title: '탈취' }))).status, 403);
    assert.equal((await api('DELETE', `/api/v1/schedules/${bSch.id}`, a.token)).status, 403);
    assert.equal(await snapshot(), before);
  }, 'FR-05-3, SC-17-2');
  await step('소유자가 삭제하면 B와 A 모두의 조회에서 사라진다', async () => {
    const tmp = (await addSchedule(b, { title: '지울 일정', categoryId: bWork })).body;
    assert.equal((await api('DELETE', `/api/v1/schedules/${tmp.id}`, b.token)).status, 204);
    assert.equal((await api('GET', `/api/v1/schedules/${tmp.id}`, b.token)).status, 404);
    assert.equal((await api('GET', `/api/v1/schedules/${tmp.id}`, a.token)).status, 404);
  }, 'FR-05-2');
  await step('수정·삭제가 B와 A의 목록·캘린더에 바로 반영된다', async () => {
    for (const u of [a, b]) {
      assert.equal((await listOf(u)).body.find((s) => s.id === bSch.id).endDate, '2026-12-20');
      assert.equal((await calendarOf(u)).body.find((o) => o.scheduleId === bSch.id).occurrenceEndDate, '2026-12-20');
      assert.ok(!titles(await listOf(u)).includes('지울 일정'));
      assert.ok(!titles(await calendarOf(u)).includes('지울 일정'));
    }
  }, 'FR-05-1~2, FR-15-2');

  // ---------------------------------------------------------------- SC-06
  scenario('SC-06', '완료 처리와 상태 확인 (오늘 12/16)');
  const s1 = (await addSchedule(a, { title: '①', startDate: '2026-12-17', endDate: '2026-12-17' })).body;
  const s2 = (await addSchedule(a, { title: '②', startDate: '2026-12-15', endDate: '2026-12-16', startTime: '09:00', endTime: '10:00' })).body;
  const s3 = (await addSchedule(a, { title: '③', startDate: '2026-12-14', endDate: '2026-12-15' })).body;
  await step('①시작 전, ②진행 중(오늘 종료시간이 지나도), ③기한 경과', async () => {
    assert.deepEqual([s1.status, s2.status, s3.status], ['not_started', 'in_progress', 'overdue']);
  }, 'FR-06-1, Q-01');
  await step('③을 완료로 지정하면 완료, 해제하면 다시 기한 경과', async () => {
    const done = await api('PUT', `/api/v1/schedules/${s3.id}/completion`, a.token);
    assert.equal(done.status, 200); assert.equal(done.body.status, 'completed');
    assert.ok((await listOf(a, '?statuses=completed')).body.some((s) => s.id === s3.id));
    const undone = await api('DELETE', `/api/v1/schedules/${s3.id}/completion`, a.token);
    assert.equal(undone.status, 200); assert.equal(undone.body.status, 'overdue');
  }, 'FR-06-2, ST-03');
  await step('공유받은 A의 완료 지정·해제는 403이고 데이터가 그대로다', async () => {
    const before = await snapshot();
    assert.equal((await api('PUT', `/api/v1/schedules/${bSch.id}/completion`, a.token)).status, 403);
    assert.equal((await api('DELETE', `/api/v1/schedules/${bSch.id}/completion`, a.token)).status, 403);
    assert.equal(await snapshot(), before);
  }, 'FR-06-3, SC-17-4');

  // ---------------------------------------------------------------- SC-07
  scenario('SC-07', '목록 필터와 정렬 (A가 B, C를 공유받음, A와 B 모두 업무 카테고리)');
  const a7 = await newUser('a7@x.com'); const b7 = await newUser('b7@x.com'); const c7 = await newUser('c7@x.com');
  const a7Work = (await addCategory(a7, '업무')).body.id; const b7Work = (await addCategory(b7, '업무')).body.id;
  await shareVia(a7, b7, [b7Work, await defaultCategoryId(b7)]); await shareVia(a7, c7, [await defaultCategoryId(c7)]);
  await addSchedule(a7, { title: 'A업무', categoryId: a7Work, startDate: '2026-12-12', endDate: '2026-12-15' });
  await addSchedule(a7, { title: 'A기본', startDate: '2026-12-13', endDate: '2026-12-13' });
  await addSchedule(b7, { title: 'B업무', categoryId: b7Work, startDate: '2026-12-10', endDate: '2026-12-11', startTime: '09:00', endTime: '10:00' });
  await addSchedule(b7, { title: 'B기본', startDate: '2026-12-20', endDate: '2026-12-21' });
  await addSchedule(c7, { title: 'C기본', startDate: '2026-12-16', endDate: '2026-12-17' });
  const visible7 = (await api('GET', '/api/v1/visible-categories', a7.token)).body;
  const cats7 = visible7.flatMap((o) => o.categories.map((c) => c.id));
  await step('1. 처음에는 A, B, C와 각자의 카테고리가 모두 선택되고 시작일시 오름차순이다', async () => {
    assert.deepEqual(visible7.map((o) => o.owner.email), ['a7@x.com', 'b7@x.com', 'c7@x.com']);
    assert.deepEqual(titles(await listOf(a7)), ['B업무', 'A업무', 'A기본', 'C기본', 'B기본']);
  }, 'FR-07-1, FR-08-1, VR-03');
  await step('2. C를 해제하면 C의 일정만 사라진다', async () => {
    assert.deepEqual(titles(await listOf(a7, `?ownerIds=${a7.id},${b7.id}`)), ['B업무', 'A업무', 'A기본', 'B기본']);
  }, 'FR-07-1');
  const sel7 = `?ownerIds=${a7.id},${b7.id}&categoryIds=${cats7.filter((id) => id !== b7Work).join(',')}`;
  await step("3. B의 '업무'만 해제하면 A의 '업무'는 남고 B의 '업무' 일정만 사라진다", async () => {
    assert.deepEqual(titles(await listOf(a7, sel7)), ['A업무', 'A기본', 'B기본']);
  }, 'FR-07-2, FR-07-4');
  await step("4. '진행 중'과 '기한 경과'를 고르면 둘 중 하나에 해당하는 일정이 나온다(OR)", async () => {
    assert.deepEqual(titles(await listOf(a7, '?statuses=in_progress,overdue')), ['B업무', 'A업무', 'A기본', 'C기본']);
  }, 'FR-07-5, Q-01');
  await step('5. 기간 12/10~12를 더하면 AND: 12/12~15 일정은 나오고 12/13 시작 일정은 나오지 않는다', async () => {
    assert.deepEqual(titles(await listOf(a7, '?statuses=in_progress,overdue&from=2026-12-10&to=2026-12-12')), ['B업무', 'A업무']);
  }, 'FR-07-5~6, VR-06');
  await step('6. 종료일시 정렬로 바꾸면 정렬만 바뀐다. 허용 밖 정렬 값은 400', async () => {
    assert.deepEqual(titles(await listOf(a7, `${sel7}&sort=end`)), ['A기본', 'A업무', 'B기본']);
    assert.equal((await listOf(a7, '?sort=title')).status, 400);
  }, 'FR-08-2, Q-09');
  await step('예외: 사용자나 카테고리를 하나도 선택하지 않으면 결과가 없고, 범위 밖 사용자 id는 조용히 빠진다', async () => {
    assert.deepEqual((await listOf(a7, '?ownerIds=')).body, []);
    assert.deepEqual((await listOf(a7, '?categoryIds=')).body, []);
    assert.deepEqual((await listOf(a7, `?ownerIds=${b.id}`)).body, []);
  }, 'FR-07-3, PR-11');

  // ---------------------------------------------------------------- SC-08
  scenario('SC-08', '캘린더 조회와 일정 구분 표시');
  const a8 = await newUser('a8@x.com'); const b8 = await newUser('b8@x.com');
  const a8Work = (await addCategory(a8, '업무')).body.id;
  await shareVia(a8, b8, [await defaultCategoryId(b8)]);
  await addSchedule(a8, { title: '행사', categoryId: a8Work, startDate: '2026-12-16', endDate: '2026-12-18' });
  await addSchedule(a8, { title: '회의', startDate: '2026-12-16', endDate: '2026-12-16', startTime: '10:00', endTime: '11:00' });
  await addSchedule(a8, { title: '종일', startDate: '2026-12-16', endDate: '2026-12-16' });
  await addSchedule(b8, { title: 'B일정', startDate: '2026-12-16', endDate: '2026-12-16' });
  await step('1. 12/16~18 일정이 세 날짜를 덮고, A와 B의 일정이 isOwn으로 구분되며, 카테고리 이름이 있다', async () => {
    const r = await calendarOf(a8); assert.equal(r.status, 200);
    const ev = r.body.find((o) => o.title === '행사');
    assert.deepEqual([ev.occurrenceStartDate, ev.occurrenceEndDate, ev.category.name, ev.isOwn], ['2026-12-16', '2026-12-18', '업무', true]);
    assert.equal(r.body.find((o) => o.title === 'B일정').isOwn, false);
  }, 'FR-09-1, FR-11-1~2');
  await step('2. 이전 달·다음 달 범위에는 해당 범위의 일정만 나온다', async () => {
    assert.deepEqual((await calendarOf(a8, '?from=2026-11-01&to=2026-11-30')).body, []);
    assert.deepEqual((await calendarOf(a8, '?from=2027-01-01&to=2027-01-31')).body, []);
  }, 'FR-09-1');
  await step('3. B를 해제하면 B의 일정이 사라진다(목록과 같은 선택 기준)', async () => {
    assert.ok(!titles(await calendarOf(a8, `?from=2026-11-29&to=2027-01-09&ownerIds=${a8.id}`)).includes('B일정'));
  }, 'FR-09-2, FR-07-1~4');
  await step('4. 일뷰 범위에서 시간 일정은 시간 값을, 종일 일정은 null을 돌려준다', async () => {
    const r = await calendarOf(a8, `?from=2026-12-16&to=2026-12-16&ownerIds=${a8.id}`);
    const meet = r.body.find((o) => o.title === '회의'); const day = r.body.find((o) => o.title === '종일');
    assert.deepEqual([meet.startTime, meet.endTime, day.startTime, day.endTime], ['10:00', '11:00', null, null]);
  }, 'FR-10-2');
  await step('예외: 카테고리를 모두 해제하면 일정이 없다', async () => {
    assert.deepEqual((await calendarOf(a8, '?from=2026-11-29&to=2027-01-09&categoryIds=')).body, []);
  }, 'FR-07-3');

  // ---------------------------------------------------------------- SC-09
  scenario('SC-09', '드래그 앤드 드롭으로 일정 변경');
  const a9 = await newUser('a9@x.com'); const b9 = await newUser('b9@x.com');
  await shareVia(a9, b9, [await defaultCategoryId(b9)]);
  const d9 = (await addSchedule(a9, { title: '이틀', startDate: '2026-12-16', endDate: '2026-12-17', startTime: '13:00', endTime: '14:00' })).body;
  const t9 = (await addSchedule(a9, { title: '열시', startDate: '2026-12-18', endDate: '2026-12-18', startTime: '10:00', endTime: '11:00' })).body;
  const b9Sch = (await addSchedule(b9, { title: 'B9' })).body;
  await step('1. 월뷰에서 12/16~17 일정을 20일로 옮기면 20~21일이 되고 시간은 그대로다', async () => {
    const r = await move(a9, d9.id, { toStartDate: '2026-12-20' });
    assert.equal(r.status, 200);
    assert.deepEqual([r.body.startDate, r.body.endDate, r.body.startTime, r.body.endTime], ['2026-12-20', '2026-12-21', '13:00', '14:00']);
  }, 'FR-12-1, BR-07');
  await step('2. 다시 조회해도 변경이 유지된다', async () => {
    const g = await api('GET', `/api/v1/schedules/${d9.id}`, a9.token);
    assert.deepEqual([g.body.startDate, g.body.endDate], ['2026-12-20', '2026-12-21']);
  }, 'FR-12-1');
  await step('3. 주·일뷰에서 10~11시 일정을 14시로 옮기면 14~15시가 된다', async () => {
    const r = await move(a9, t9.id, { toStartDate: '2026-12-18', toStartTime: '14:00' });
    assert.deepEqual([r.body.startTime, r.body.endTime], ['14:00', '15:00']);
  }, 'FR-12-2');
  await step('예외: 공유된 B의 일정은 옮길 수 없고(403) 데이터가 그대로다', async () => {
    const before = await snapshot();
    const r = await move(a9, b9Sch.id, { toStartDate: '2026-12-20' });
    assert.equal(r.status, 403); assert.equal(codeOf(r), 'SCHEDULE_FORBIDDEN'); assert.equal(await snapshot(), before);
  }, 'FR-12-3~4');

  // ---------------------------------------------------------------- SC-10
  scenario('SC-10', '반복 일정 등록과 변경');
  let weekly;
  await step('매주 일정(종료일 없음)은 한 건만 늘어난다', async () => {
    const before = await dbCount('schedules');
    const r = await addSchedule(a, { startDate: '2026-12-16', endDate: '2026-12-16', startTime: '10:00', endTime: '11:00', recurrence: 'weekly' });
    assert.equal(r.status, 201); weekly = r.body; assert.equal(await dbCount('schedules'), before + 1);
  }, 'FR-18-1, Q-04');
  let limited; let monthEnd;
  await step('반복 종료일 12/31 지정, 1/31 매월 일정을 등록할 수 있다', async () => {
    limited = await addSchedule(a, { title: '종료일 있음', startDate: '2026-12-16', endDate: '2026-12-16', recurrence: 'weekly', recurrenceEndDate: '2026-12-31' });
    monthEnd = await addSchedule(a, { title: '월말', startDate: '2027-01-31', endDate: '2027-01-31', recurrence: 'monthly' });
    assert.equal(limited.status, 201); assert.equal(monthEnd.status, 201);
  }, 'FR-18-1, Q-04');
  await step('반복 종료일 12/31 뒤로는 회차가 나타나지 않는다', async () => {
    const occ = (await calendarOf(a, '?from=2026-12-01&to=2027-01-31')).body.filter((o) => o.scheduleId === limited.body.id);
    assert.deepEqual(occ.map((o) => o.occurrenceStartDate), ['2026-12-16', '2026-12-23', '2026-12-30']);
  }, 'FR-18-4, Q-17');
  await step('1/31 매월 일정은 평년 2월에는 28일, 30일까지인 달에는 30일에 나타난다', async () => {
    const occ = (await calendarOf(a, '?from=2027-01-01&to=2027-04-30')).body.filter((o) => o.scheduleId === monthEnd.body.id);
    assert.deepEqual(occ.map((o) => o.occurrenceStartDate), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  }, 'FR-18-5, Q-04');
  await step('반복 종료일이 시작일보다 빠르면 400', async () => {
    assert.equal((await addSchedule(a, { recurrence: 'weekly', recurrenceEndDate: '2026-12-01' })).status, 400);
  }, 'FR-18');
  await step('8일짜리 매주 반복은 400', async () => {
    assert.equal((await addSchedule(a, { startDate: '2026-12-16', endDate: '2026-12-23', recurrence: 'weekly' })).status, 400);
  }, 'FR-18-2');
  await step('반복 없는 일정은 한 번만 나타난다(recurrence=none)', async () => { assert.equal(s1.recurrence, 'none'); }, 'FR-18-6');
  await step('수정은 확인 없이는 400이고 바뀌지 않으며, 확인하면 전체에 적용된다', async () => {
    const body = asInput(weekly, { title: '주간회의' });
    const before = await snapshot();
    const r = await api('PUT', `/api/v1/schedules/${weekly.id}`, a.token, body);
    assert.equal(r.status, 400); assert.equal(codeOf(r), 'SCHEDULE_RECURRENCE_CONFIRM_REQUIRED'); assert.equal(await snapshot(), before);
    const ok = await api('PUT', `/api/v1/schedules/${weekly.id}?confirmRecurrence=true`, a.token, body);
    assert.equal(ok.status, 200); assert.equal(ok.body.title, '주간회의');
  }, 'FR-18-3, Q-03');
  await step('삭제도 확인 없이는 400, 확인하면 204', async () => {
    const t = (await addSchedule(a, { recurrence: 'daily' })).body;
    assert.equal((await api('DELETE', `/api/v1/schedules/${t.id}`, a.token)).status, 400);
    assert.equal((await api('DELETE', `/api/v1/schedules/${t.id}?confirmRecurrence=true`, a.token)).status, 204);
  }, 'FR-18-3');
  await step('시작일자 수정 시 회차 완료 기록이 지워진다(Q-16)', async () => {
    const t = (await addSchedule(a, { startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' })).body;
    assert.equal((await api('PUT', `/api/v1/schedules/${t.id}/occurrences/2026-12-09/completion`, a.token)).status, 200);
    assert.equal(await dbCount('occurrence_completions'), 1);
    const r = await api('PUT', `/api/v1/schedules/${t.id}?confirmRecurrence=true`, a.token, asInput(t, { startDate: '2026-12-03', endDate: '2026-12-03' }));
    assert.equal(r.status, 200); assert.equal(await dbCount('occurrence_completions'), 0);
  }, 'Q-16');
  await step('회차를 드래그하면 확인 없이는 400이고, 확인하면 모든 회차가 같은 간격으로 옮겨진다', async () => {
    const body = { fromOccurrenceStartDate: '2026-12-23', toStartDate: '2026-12-24' };
    const before = await snapshot();
    const r = await move(a, weekly.id, body);
    assert.equal(r.status, 400); assert.equal(codeOf(r), 'SCHEDULE_RECURRENCE_CONFIRM_REQUIRED'); assert.equal(await snapshot(), before);
    const ok = await move(a, weekly.id, body, '?confirmRecurrence=true');
    assert.equal(ok.status, 200); assert.equal(ok.body.startDate, '2026-12-17');
    const occ = (await calendarOf(a, '?from=2026-12-01&to=2026-12-31')).body.filter((o) => o.scheduleId === weekly.id);
    assert.deepEqual(occ.map((o) => o.occurrenceStartDate), ['2026-12-17', '2026-12-24', '2026-12-31']);
  }, 'FR-12-5, FR-18-3, Q-03');

  // ---------------------------------------------------------------- SC-11
  scenario('SC-11', '반복 일정의 표시와 회차 완료 (12/2 시작 매주)');
  const a11 = await newUser('a11@x.com');
  const w11 = (await addSchedule(a11, { title: '주간', startDate: '2026-12-02', endDate: '2026-12-02', recurrence: 'weekly' })).body;
  await step('1. 월뷰에 조회 범위의 모든 회차(12/2, 9, 16, 23, 30)가 나타난다', async () => {
    const occ = (await calendarOf(a11, '?from=2026-12-01&to=2026-12-31')).body;
    assert.deepEqual(occ.map((o) => o.occurrenceStartDate), ['2026-12-02', '2026-12-09', '2026-12-16', '2026-12-23', '2026-12-30']);
  }, 'FR-19-1, VR-10');
  await step('2. 목록에는 한 건만 나타난다', async () => { assert.deepEqual(titles(await listOf(a11)), ['주간']); }, 'FR-19-1, VR-07');
  await step('3. 기간 12/10~12에는 나오지 않고 12/8~10에는 한 건으로 나온다', async () => {
    assert.deepEqual((await listOf(a11, '?from=2026-12-10&to=2026-12-12')).body, []);
    assert.deepEqual(titles(await listOf(a11, '?from=2026-12-08&to=2026-12-10')), ['주간']);
  }, 'FR-19-2');
  await step('4. 12/9 회차를 완료해도 다른 회차의 완료 여부는 바뀌지 않는다', async () => {
    const r = await api('PUT', `/api/v1/schedules/${w11.id}/occurrences/2026-12-09/completion`, a11.token);
    assert.equal(r.status, 200); assert.equal(r.body.status, 'completed');
    const occ = (await calendarOf(a11, '?from=2026-12-01&to=2026-12-31')).body;
    assert.deepEqual(occ.map((o) => o.isCompleted), [false, true, false, false, false]);
  }, 'FR-19-3, Q-14');
  await step('5. 목록 상태는 가장 최근에 시작된 12/16 회차 기준 진행 중이다', async () => {
    const [row] = (await listOf(a11)).body;
    assert.deepEqual([row.status, row.hasOverdueOccurrence], ['in_progress', true]);
  }, 'FR-19-4, Q-02');
  await step("6. '기한 경과' 필터에 지난 미완료 회차(12/2) 때문에 이 일정이 나온다", async () => {
    assert.deepEqual(titles(await listOf(a11, '?statuses=overdue')), ['주간']);
  }, 'FR-19-4, Q-02');
  await step('예외: 다른 사용자의 회차 완료는 거부되고, 반복 일정에는 일정 단위 완료를 제공하지 않는다', async () => {
    const before = await snapshot();
    assert.equal((await api('PUT', `/api/v1/schedules/${w11.id}/occurrences/2026-12-16/completion`, b.token)).status, 404);
    assert.equal(codeOf(await api('PUT', `/api/v1/schedules/${w11.id}/completion`, a11.token)), 'SCHEDULE_RECURRING');
    assert.equal(await snapshot(), before);
  }, 'FR-06-3, FR-19-5');

  // ---------------------------------------------------------------- SC-12
  scenario('SC-12', '공유 요청');
  const a12 = await newUser('a12@x.com'); const b12 = await newUser('b12@x.com'); const c12 = await newUser('c12@x.com');
  let req12;
  await step('1~2. 정확한 이메일과 200자 이유로 요청하면 B의 받은 요청 목록에 나타난다(부분 이메일은 거부)', async () => {
    assert.equal((await api('POST', '/api/v1/share-requests', a12.token, { ownerEmail: 'b12@', reason: '이유' })).status, 400);
    req12 = await requestShare(a12, b12, '가'.repeat(200)); assert.equal(req12.status, 201);
    const received = (await api('GET', '/api/v1/share-requests?role=received', b12.token)).body;
    assert.deepEqual(received.map((x) => [x.id, x.requester.email]), [[req12.body.id, 'a12@x.com']]);
  }, 'FR-13-1~2, Q-10');
  await step('예외: 이유가 비어 있거나 201자이면 400', async () => {
    for (const reason of ['', '가'.repeat(201)]) {
      const r = await requestShare(a12, c12, reason); assert.equal(r.status, 400); assert.equal(codeOf(r), 'SHARE_REQUEST_REASON_INVALID');
    }
  }, 'FR-13-2');
  await step('예외: 가입되지 않은 이메일은 404, 자신의 이메일은 400', async () => {
    assert.equal(codeOf(await requestShare(a12, { email: 'nobody@x.com' })), 'SHARE_REQUEST_OWNER_NOT_FOUND');
    assert.equal(codeOf(await requestShare(a12, a12)), 'SHARE_REQUEST_SELF');
  }, 'FR-13-3, Q-19');
  await step('예외: 같은 상대에게 대기 중인 요청이 있으면 409', async () => {
    const r = await requestShare(a12, b12); assert.equal(r.status, 409); assert.equal(codeOf(r), 'SHARE_REQUEST_ALREADY_PENDING');
  }, 'FR-13-4, Q-05');
  await step('예외: 이미 그 상대의 일정을 공유받고 있으면 409', async () => {
    assert.equal((await decide(b12, req12.body.id, 'approve', { categoryIds: [await defaultCategoryId(b12)] })).status, 201);
    const r = await requestShare(a12, b12); assert.equal(r.status, 409); assert.equal(codeOf(r), 'SHARE_ALREADY_ACTIVE');
  }, 'FR-13-4, Q-06');
  await step('예외: 거절된 뒤에는 다시 요청할 수 있다', async () => {
    const r = await requestShare(a12, c12); assert.equal((await decide(c12, r.body.id, 'reject')).status, 200);
    assert.equal((await requestShare(a12, c12)).status, 201);
  }, 'FR-13-5, Q-05');
  await step('예외: 철회하면 받은 요청에서 사라지고 다시 요청할 수 있다', async () => {
    const pending = (await api('GET', '/api/v1/share-requests?role=sent', a12.token)).body.find((x) => x.owner.email === 'c12@x.com' && x.status === 'pending');
    assert.equal((await decide(a12, pending.id, 'withdraw')).status, 200);
    assert.deepEqual((await api('GET', '/api/v1/share-requests?role=received', c12.token)).body, []);
    assert.equal((await requestShare(a12, c12)).status, 201);
  }, 'FR-13-6, Q-13');

  // ---------------------------------------------------------------- SC-13
  scenario('SC-13', '공유 요청 승인과 거절');
  const a13 = await newUser('a13@x.com'); const b13 = await newUser('b13@x.com'); const c13 = await newUser('c13@x.com');
  const b13Default = await defaultCategoryId(b13);
  const b13Work = (await addCategory(b13, '업무')).body.id; const b13Private = (await addCategory(b13, '개인')).body.id;
  await addSchedule(b13, { title: 'B13업무', categoryId: b13Work }); await addSchedule(b13, { title: 'B13개인', categoryId: b13Private });
  const req13 = (await requestShare(a13, b13, '팀 일정 확인')).body;
  let share13;
  await step('1. B가 받은 요청에서 요청자와 이유를 확인한다', async () => {
    const [r] = (await api('GET', '/api/v1/share-requests?role=received', b13.token)).body;
    assert.deepEqual([r.requester.email, r.reason, r.status], ['a13@x.com', '팀 일정 확인', 'pending']);
  }, 'FR-14-1');
  await step('예외: 카테고리를 하나도 고르지 않으면 승인할 수 없다', async () => {
    const before = await snapshot();
    const r = await decide(b13, req13.id, 'approve', { categoryIds: [] });
    assert.equal(r.status, 400); assert.equal(codeOf(r), 'SHARE_CATEGORY_REQUIRED'); assert.equal(await snapshot(), before);
  }, 'FR-14-1, BR-11');
  await step("3. '기본'과 '업무'를 골라 승인하면 공유가 시작되고 '개인'은 보이지 않는다", async () => {
    const r = await decide(b13, req13.id, 'approve', { categoryIds: [b13Default, b13Work] });
    assert.equal(r.status, 201); share13 = r.body;
    assert.deepEqual(r.body.categories.map((c) => c.name), ['기본', '업무']);
    const t = titles(await listOf(a13)); assert.ok(t.includes('B13업무') && !t.includes('B13개인'));
  }, 'FR-14-1~2, BR-11');
  await step('예외: 이미 승인한 요청의 재처리는 409, 소유자가 아닌 사용자의 승인·거절은 404', async () => {
    const before = await snapshot();
    assert.equal((await decide(b13, req13.id, 'approve', { categoryIds: [b13Default] })).status, 409);
    assert.equal((await decide(b13, req13.id, 'reject')).status, 409);
    assert.equal((await decide(c13, req13.id, 'reject')).status, 404);
    assert.equal(await snapshot(), before);
  }, 'FR-14-4');
  await step('거절: 공유가 생기지 않고 요청자는 보낸 요청에서 거절을 확인한다', async () => {
    const r = (await requestShare(c13, b13)).body;
    assert.equal((await decide(b13, r.id, 'reject')).body.status, 'rejected');
    assert.deepEqual((await sharesOf(c13, 'requester')).body, []);
    assert.equal((await api('GET', '/api/v1/share-requests?role=sent', c13.token)).body[0].status, 'rejected');
  }, 'FR-14-3, Q-05');

  // ---------------------------------------------------------------- SC-14
  scenario('SC-14', '공유된 일정 조회');
  await step("A는 공유 승인된 B의 '업무' 일정만 볼 수 있고 '개인' 일정은 404", async () => {
    assert.equal((await api('GET', `/api/v1/schedules/${bSch.id}`, a.token)).status, 200);
    const hidden = await api('GET', `/api/v1/schedules/${bHidden.id}`, a.token);
    assert.equal(hidden.status, 404); assert.ok(!hidden.text.includes('B 비공개'));
  }, 'FR-15-1, VR-01');
  await step("사용자 필터에 A와 B가 있고 B의 '업무'만 보이며 '개인'은 이름도 나오지 않는다", async () => {
    const v = await api('GET', '/api/v1/visible-categories', a.token);
    assert.deepEqual(v.body.map((o) => o.owner.email), ['a@x.com', 'b@x.com']);
    assert.ok(!v.text.includes('개인'));
    const listed = await listOf(a); assert.ok(titles(listed).includes('B 일정')); assert.ok(!listed.text.includes('B 비공개'));
  }, 'FR-15-1, FR-07-1, VR-02');
  await step('2. 캘린더에서 A의 일정과 B의 일정이 isOwn으로 구분된다', async () => {
    const occ = (await calendarOf(a)).body;
    assert.equal(occ.find((o) => o.scheduleId === bSch.id).isOwn, false); assert.ok(occ.some((o) => o.isOwn));
  }, 'FR-11-1, VR-11');
  await step("3~4. B가 수정한 내용과 '업무'에 새로 추가한 일정이 A의 다시 조회에 보인다", async () => {
    assert.equal((await api('PUT', `/api/v1/schedules/${bSch.id}`, b.token, asInput(bSch, { endDate: '2026-12-21' }))).status, 200);
    await addSchedule(b, { title: 'B 새 일정', categoryId: bWork });
    const listed = (await listOf(a)).body;
    assert.equal(listed.find((s) => s.id === bSch.id).endDate, '2026-12-21'); assert.ok(listed.some((s) => s.title === 'B 새 일정'));
  }, 'FR-15-2~3, Q-07');
  await step('5. B의 목록에는 A의 일정이 보이지 않는다(단방향)', async () => {
    assert.ok((await listOf(b)).body.every((s) => s.owner.id === b.id));
  }, 'FR-15-4');
  await step('6. A는 B의 일정을 열어 볼 수만 있다(완료 지정 403, 데이터 불변)', async () => {
    assert.equal((await api('GET', `/api/v1/schedules/${bSch.id}`, a.token)).body.isOwn, false);
    const before = await snapshot();
    assert.equal((await api('PUT', `/api/v1/schedules/${bSch.id}/completion`, a.token)).status, 403);
    assert.equal(await snapshot(), before);
  }, 'FR-15-5, Q-20');

  // ---------------------------------------------------------------- SC-15
  scenario('SC-15', "공유 카테고리 변경 (B13이 '기본', '업무'를 A13에게 공유 중)");
  const changeCategories = (u, categoryIds) => api('PUT', `/api/v1/shares/${share13.id}/categories`, u.token, { categoryIds });
  await step("1. B가 '개인'을 추가하면 A의 다음 조회부터 '개인' 일정이 보인다", async () => {
    assert.equal((await changeCategories(b13, [b13Default, b13Work, b13Private])).status, 200);
    assert.ok(titles(await listOf(a13)).includes('B13개인'));
  }, 'FR-17-1, Q-06');
  await step("2. B가 '기본'과 '개인'을 제외하면 그 일정이 보이지 않는다", async () => {
    const r = await changeCategories(b13, [b13Work]);
    assert.deepEqual(r.body.categories.map((c) => c.name), ['업무']);
    const t = titles(await listOf(a13)); assert.ok(t.includes('B13업무') && !t.includes('B13개인'));
  }, 'FR-17-1');
  await step("3. 마지막 남은 '업무'를 제외하면 400으로 거부하고(공유 중단 안내) 공유가 유지된다", async () => {
    const before = await snapshot();
    const r = await changeCategories(b13, []);
    assert.equal(r.status, 400); assert.equal(codeOf(r), 'SHARE_LAST_CATEGORY'); assert.equal(await snapshot(), before);
    assert.equal((await sharesOf(a13, 'requester')).body.length, 1);
  }, 'FR-17-2, Q-06');
  await step('예외: 요청자의 변경은 403, 제3자의 변경은 404이고 데이터가 그대로다', async () => {
    const before = await snapshot();
    assert.equal((await changeCategories(a13, [b13Work, b13Private])).status, 403);
    assert.equal((await changeCategories(c13, [b13Work])).status, 404);
    assert.equal(await snapshot(), before);
  }, 'FR-17, PR-25');

  // ---------------------------------------------------------------- SC-16
  scenario('SC-16', '공유 취소와 중단');
  await step('1~3. A가 공유를 취소하면 공유 전체가 종료되고 B의 일정은 A에게서 사라지며 B에게는 남는다', async () => {
    const r = await api('POST', `/api/v1/shares/${abShare.id}/cancel`, a.token);
    assert.equal(r.status, 200); assert.deepEqual([r.body.status, r.body.categories], ['ended', []]);
    assert.equal((await api('GET', `/api/v1/schedules/${bSch.id}`, a.token)).status, 404);
    assert.ok(!titles(await listOf(a)).includes('B 일정'));
    assert.ok(!(await calendarOf(a)).body.some((o) => o.scheduleId === bSch.id));
    assert.ok(titles(await listOf(b)).includes('B 일정'));
  }, 'FR-16-1~2, SH-01, Q-11');
  await step('4. 종료된 공유는 되살릴 수 없고(409) 새 요청과 승인으로 새 공유가 생긴다. 소유자의 중단도 같다', async () => {
    assert.equal((await api('POST', `/api/v1/shares/${abShare.id}/cancel`, a.token)).status, 409);
    assert.equal((await api('POST', `/api/v1/shares/${abShare.id}/stop`, b.token)).status, 409);
    const again = await shareVia(a, b, [bWork]); assert.notEqual(again.id, abShare.id);
    assert.equal((await api('GET', `/api/v1/schedules/${bSch.id}`, a.token)).status, 200);
    const stopped = await api('POST', `/api/v1/shares/${again.id}/stop`, b.token);
    assert.equal(stopped.body.status, 'ended'); assert.equal((await api('GET', `/api/v1/schedules/${bSch.id}`, a.token)).status, 404);
  }, 'FR-16-3, SH-02');
  await step('예외: 당사자가 아닌 사용자의 취소는 404, 역할이 다른 처리는 403이고 데이터가 그대로다', async () => {
    const before = await snapshot();
    assert.equal((await api('POST', `/api/v1/shares/${share13.id}/cancel`, a.token)).status, 404);
    assert.equal((await api('POST', `/api/v1/shares/${share13.id}/stop`, a13.token)).status, 403);
    assert.equal(await snapshot(), before);
  }, 'FR-16-4');

  // ---------------------------------------------------------------- SC-17
  scenario('SC-17', "권한 위반 요청 (A, B, C. B가 '업무'만 A에게 공유)");
  const c = await newUser('c@x.com');
  const share17 = await shareVia(a, b, [bWork]); // SC-16에서 종료된 공유 대신 새 요청·승인으로 공유를 만든다
  a.token = (await login('a@x.com')).body.accessToken;
  await step('1. 비로그인 요청 거부', async () => { assert.equal((await api('GET', `/api/v1/schedules/${bSch.id}`)).status, 401); }, 'FR-01-3');
  await step('2. A의 B 일정 수정·삭제 거부', async () => {
    assert.equal((await api('DELETE', `/api/v1/schedules/${bSch.id}`, a.token)).status, 403);
    assert.equal((await api('PUT', `/api/v1/schedules/${bSch.id}`, a.token, asInput(bSch, { title: '탈취' }))).status, 403);
  }, 'FR-05-3');
  await step('3. C가 공유받지 않은 B의 일정 조회 불가(404, 제목 미노출)', async () => {
    const r = await api('GET', `/api/v1/schedules/${bSch.id}`, c.token); assert.equal(r.status, 404); assert.ok(!r.text.includes('B 일정'));
  }, 'FR-05-4');
  await step('4. A가 B의 일정 완료 지정·해제 거부(403, 데이터 불변)', async () => {
    const before = await snapshot();
    assert.equal((await api('PUT', `/api/v1/schedules/${bSch.id}/completion`, a.token)).status, 403);
    assert.equal((await api('DELETE', `/api/v1/schedules/${bSch.id}/completion`, a.token)).status, 403);
    assert.equal(await snapshot(), before);
  }, 'FR-06-3');
  await step('5. A가 B의 일정 드래그 거부(403, 데이터 불변)', async () => {
    const before = await snapshot();
    assert.equal((await move(a, bSch.id, { toStartDate: '2026-12-25' })).status, 403);
    assert.equal((await move(a, bSch.id, { toStartDate: '2026-12-25', toStartTime: '09:00' })).status, 403);
    assert.equal(await snapshot(), before);
  }, 'FR-12-3');
  await step('6. C의 승인·거절은 404, B가 이미 처리한 요청의 재처리는 409(데이터 불변)', async () => {
    const before = await snapshot();
    assert.equal((await decide(c, share17.shareRequestId, 'approve', { categoryIds: [await defaultCategoryId(c)] })).status, 404);
    assert.equal((await decide(c, share17.shareRequestId, 'reject')).status, 404);
    assert.equal((await decide(b, share17.shareRequestId, 'approve', { categoryIds: [bWork] })).status, 409);
    assert.equal((await decide(b, share17.shareRequestId, 'reject')).status, 409);
    assert.equal(await snapshot(), before);
  }, 'FR-14-4');
  await step('7. A가 B의 승인되지 않은 카테고리 일정 조회 시 이름·제목 없음', async () => {
    const r = await api('GET', `/api/v1/schedules/${bHidden.id}`, a.token); assert.equal(r.status, 404);
    assert.ok(!r.text.includes('개인') && !r.text.includes('B 비공개'));
    assert.ok(!(await categories(a)).text.includes('개인'));
  }, 'FR-15-1');
  await step('8. C가 A·B 사이 공유 취소·중단 거부(404, 공유 유지)', async () => {
    const before = await snapshot();
    assert.equal((await api('POST', `/api/v1/shares/${share17.id}/cancel`, c.token)).status, 404);
    assert.equal((await api('POST', `/api/v1/shares/${share17.id}/stop`, c.token)).status, 404);
    assert.equal(await snapshot(), before);
    assert.ok((await sharesOf(a, 'requester')).body.some((x) => x.id === share17.id));
  }, 'FR-16-4');
  await step('9. 위조·만료·alg=none·폐기된 액세스 토큰 거부', async () => {
    const sid = jwt.decode(a.token).sid;
    const forged = forge({ sub: String(a.id), sid }, 'wrong-secret-wrong-secret-wrong-secret', { expiresIn: 60 });
    const expired = forge({ sub: String(a.id), sid }, TEST_JWT_SECRET, { expiresIn: -5 });
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: String(a.id), sid })).toString('base64url')}.`;
    for (const t of [forged, expired, none, 'garbage']) assert.equal((await categories({ token: t })).status, 401);
    const l = await login('a@x.com'); await api('POST', '/api/v1/auth/logout', null, { refreshToken: l.body.refreshToken });
    assert.equal((await categories({ token: l.body.accessToken })).status, 401);
  }, 'FR-01-5, 7');
  await step('10. 교체된 리프레시 토큰으로 갱신하면 거부하고 세션 폐기', async () => {
    const l = await login('c@x.com'); const r1 = await api('POST', '/api/v1/auth/refresh', null, { refreshToken: l.body.refreshToken });
    assert.equal(r1.status, 200);
    assert.equal((await api('POST', '/api/v1/auth/refresh', null, { refreshToken: l.body.refreshToken })).status, 401);
    assert.equal((await categories({ token: r1.body.accessToken })).status, 401);
  }, 'FR-01-9');
  await step('11. 허용 목록 밖의 출처는 거부하고 데이터를 바꾸지 않는다(갱신 포함)', async () => {
    const evil = { Origin: 'http://evil.example' };
    const before = await snapshot(); const users = await dbCount('users');
    assert.equal((await api('POST', '/api/v1/auth/refresh', null, { refreshToken: c.refresh }, evil)).status, 403);
    assert.equal((await addScheduleFrom(c, evil)).status, 403);
    assert.equal((await api('POST', '/api/v1/auth/signup', null, { email: 'evil@x.com', password: PW }, evil)).status, 403);
    assert.equal(await snapshot(), before); assert.equal(await dbCount('users'), users);
    const ok = await api('GET', '/api/health', null, null, { Origin: 'http://localhost:5173' });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  }, 'NFR-07');
  await step('입력 방어: 비정상 JSON, 과대 본문, SQL 문자열 제목은 안전하게 처리된다', async () => {
    const bad = await fetch(`${app.url}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
    assert.equal(bad.status, 400);
    const token = (await login('a@x.com')).body.accessToken;
    const big = await api('POST', '/api/v1/schedules', token, { title: 'x'.repeat(200000) });
    assert.ok([400, 413].includes(big.status), `과대 본문 상태 ${big.status}`); // 서버는 본문 파싱 오류를 400으로 통일한다
    const inj = await api('POST', '/api/v1/schedules', token, { title: "'; DROP TABLE schedules;--", startDate: '2026-12-18', endDate: '2026-12-18' });
    assert.equal(inj.status, 201); assert.ok(await dbCount('schedules') > 0);
    assert.equal((await api('GET', '/api/v1/schedules/1%27%20OR%201=1', token)).status, 404);
  }, 'PR-31, NFR-03');

  scenario('SC-18', '휴대폰 화면(반응형 웹)에서의 사용');
  skip('반응형 레이아웃은 프론트엔드 범위(API 테스트 대상 아님)', 'FE-16', 'NFR-01');

  scenario('OPS', '운영 점검(헬스 체크, 오류 형식, 로그)');
  await step('헬스 체크는 인증 없이 DB 상태와 지연 시간을 돌려준다', async () => {
    const r = await api('GET', '/api/health'); assert.equal(r.status, 200);
    assert.equal(r.body.checks.database.status, 'up'); assert.equal(typeof r.body.checks.database.queryMs, 'number');
  }, 'PR-35');
  await step('없는 경로는 공통 오류 형식 404이고 내부 정보가 없다', async () => {
    const r = await api('GET', '/api/nope'); assert.equal(r.status, 404); assert.equal(codeOf(r), 'COMMON_ROUTE_NOT_FOUND');
    assert.ok(!/stack|node_modules/.test(r.text));
  }, 'PR-32');
  await step('로그에 비밀번호·토큰·일정 제목이 남지 않는다', async () => {
    const logs = JSON.stringify(app.logger.lines);
    for (const secret of [PW, a.refresh, c.refresh, 'DROP TABLE', 'B 비공개', 'B 일정']) assert.ok(!logs.includes(secret), `로그 노출: ${secret.slice(0, 6)}`);
  }, 'PR-33');
} finally {
  await app.close();
}

function addScheduleFrom(user, headers) {
  return api('POST', '/api/v1/schedules', user.token, { title: 'x', startDate: '2026-12-18', endDate: '2026-12-18' }, headers);
}

// ---------------------------------------------------------------- 리포트
const allSteps = results.flatMap((r) => r.steps);
const count = (s) => allSteps.filter((x) => x.status === s).length;
const total = allSteps.length;
const icon = { PASS: '✅', FAIL: '❌', SKIP: '⏭️' };
const verdict = (r) => (r.steps.some((s) => s.status === 'FAIL') ? 'FAIL'
  : r.steps.every((s) => s.status === 'SKIP') ? 'SKIP' : r.steps.some((s) => s.status === 'SKIP') ? 'PARTIAL' : 'PASS');
const label = { PASS: '✅ 통과', FAIL: '❌ 실패', SKIP: '⏭️ 미구현', PARTIAL: '🟡 일부 미구현' };
const n = (r, s) => r.steps.filter((x) => x.status === s).length;
const executed = count('PASS') + count('FAIL');

const lines = [
  '# TCalendar 백엔드 API 시나리오 테스트 리포트', '',
  `- 실행 시각: ${new Date().toISOString()} (기준 시각 고정: 2026-12-16 한국 시간)`,
  `- 총 ${total}단계: ✅ 통과 ${count('PASS')} / ❌ 실패 ${count('FAIL')} / ⏭️ 미구현 건너뜀 ${count('SKIP')}`,
  `- 구현된 범위(통과+실패) 통과율: ${executed ? Math.round((count('PASS') / executed) * 100) : 0}%`, '',
  '## 시나리오 요약', '', '| 시나리오 | 제목 | 결과 | 통과 | 실패 | 건너뜀 |', '|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.sc} | ${r.title} | ${label[verdict(r)]} | ${n(r, 'PASS')} | ${n(r, 'FAIL')} | ${n(r, 'SKIP')} |`),
  '', '## 상세', '',
];
for (const r of results) {
  lines.push(`### ${r.sc} ${r.title}`, '');
  for (const s of r.steps) lines.push(`- ${icon[s.status]} ${s.name}${s.ref ? ` _(${s.ref})_` : ''}${s.detail ? `  \n  → ${s.detail}` : ''}`);
  lines.push('');
}
const failed = results.flatMap((r) => r.steps.filter((s) => s.status === 'FAIL').map((s) => `${r.sc}: ${s.name} → ${s.detail}`));
lines.push('## 실패 항목', '', ...(failed.length ? failed.map((f) => `- ${f}`) : ['없음']), '');
const dir = fileURLToPath(new URL('../reports/', import.meta.url));
mkdirSync(dir, { recursive: true });
const out = `${dir}e2e-report.md`;
writeFileSync(out, lines.join('\n'), 'utf8');

console.log('\n=== TCalendar 시나리오 테스트 결과 ===');
for (const r of results) {
  console.log(`${label[verdict(r)]}  ${r.sc} ${r.title} (통과 ${n(r, 'PASS')}, 실패 ${n(r, 'FAIL')}, 건너뜀 ${n(r, 'SKIP')})`);
  for (const s of r.steps.filter((x) => x.status === 'FAIL')) console.log(`     ❌ ${s.name}\n        ${s.detail}`);
}
console.log(`\n총 ${total}단계: 통과 ${count('PASS')}, 실패 ${count('FAIL')}, 건너뜀 ${count('SKIP')}\n리포트: ${out}`);
process.exit(count('FAIL') ? 1 : 0);
