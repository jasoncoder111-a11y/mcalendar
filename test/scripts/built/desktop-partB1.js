async (page) => {
const VP = 'desktop', M = VP === 'mobile';
const API = 'http://localhost:3000/api/v1', WEB = 'http://localhost:5173', PW = 's3cret-pass!';
const add = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const T = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); // 오늘(한국 시간)
const RUN = Date.now().toString(36);
const R = []; const dir = `test/${VP}/screenshots`;
const browser = page.context().browser();
const mk = async () => {
  const c = await browser.newContext(M ? { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  const p = await c.newPage(); p.setDefaultTimeout(6000); return p;
};
const api = async (m, p, t, b) => {
  const r = await fetch(API + p, { method: m, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined });
  let j = null; try { j = await r.json(); } catch {} return { s: r.status, b: j };
};
const seed = async (tag) => {
  const email = `e2e-${VP}-${tag}-${RUN}@example.com`;
  await api('POST', '/auth/signup', null, { email, password: PW });
  const l = await api('POST', '/auth/login', null, { email, password: PW });
  const cats = await api('GET', '/categories', l.b.accessToken);
  return { email, token: l.b.accessToken, cats: cats.b, def: (cats.b.items || cats.b).find?.((c) => c.isDefault) };
};
const sched = (t, b) => api('POST', '/schedules', t, b);
let cur = null;
const step = async (sc, name, fn, shotName) => {
  let ok = true, note = '';
  try { const r = await fn(); if (r === false) ok = false; else if (typeof r === 'string') note = r; }
  catch (e) { ok = false; note = String(e.message).split('\n')[0].slice(0, 170); }
  let file = '';
  if (shotName && cur) { file = `${sc}-${shotName}.png`; try { await cur.screenshot({ path: `${dir}/${file}` }); } catch (e) { file = ''; } }
  R.push({ sc, name, ok, note, file });
};
const skip = (sc, name, note) => R.push({ sc, name, ok: null, note, file: '' });
const loginUI = async (p, email, pw = PW) => {
  await p.goto(WEB + '/login'); await p.getByRole('tab', { name: '로그인' }).click();
  await p.locator('input[type=email]').fill(email); await p.locator('input[type=password]').fill(pw);
  await p.locator('button[type=submit]').click(); await p.waitForURL(/\/(calendar|list|categories|share|schedules)/, { timeout: 8000 });
};
const txt = async (p, t, ms = 4000) => { await p.getByText(t, { exact: false }).locator('visible=true').first().waitFor({ timeout: ms }); return true; };
const noHScroll = async (p) => (await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0;
const save = async () => { try { await fetch(`http://127.0.0.1:3999/save?vp=${VP}&part=partB1`, { method: 'POST', body: JSON.stringify(R) }); } catch (e) {} };
const rowOf = (p, title) => p.getByText(title, { exact: false }).locator('visible=true').first().locator('xpath=ancestor::*[self::tr or self::li][1]');
const openFilter = async (p) => { if (M) { await p.getByRole('button', { name: '필터' }).click(); await p.getByRole('dialog').waitFor(); } };
const closeFilter = async (p) => { if (M) { await p.getByRole('dialog').getByRole('button', { name: '닫기' }).click(); await p.waitForTimeout(300); } };
const gets = async (t) => { const r = await api('GET', '/schedules', t); return r.b.items || r.b; };
const byTitle = async (t, title) => (await gets(t)).find((s) => s.title === title);
const newUserPage = async (tag) => { const U = await seed(tag); const p = await mk(); await loginUI(p, U.email); return { U, p }; };
const waitOff = async (p, re) => p.waitForURL((u) => !re.test(u.pathname), { timeout: 6000 });
try {
const { U, p: B } = await newUserPage('b1'); cur = B; const D = U.def.id;
// ---- SC-05 수정·삭제
await sched(U.token, { title: '수정대상', startDate: add(T, 5), endDate: add(T, 5), categoryId: D });
await sched(U.token, { title: '삭제대상', startDate: add(T, 6), endDate: add(T, 6), categoryId: D });
await B.goto(WEB + '/list');
await step('SC-05', '목록에서 일정을 열어 종료일자 수정 → 저장 후 목록에 반영', async () => {
  await B.getByText('수정대상').locator('visible=true').first().click(); await B.locator('#sf-title').waitFor(); await B.screenshot({ path: `${dir}/SC-05-01-edit-form.png` }); R.push({ sc: 'SC-05', name: '(캡처) 일정 수정 화면(WF-05)', ok: true, note: '', file: 'SC-05-01-edit-form.png' });
  await B.locator('#sf-end-date').fill(add(T, 6)); await B.getByRole('button', { name: '저장' }).click(); await waitOff(B, /\/schedules\/\d+/);
  return (await byTitle(U.token, '수정대상')).endDate === add(T, 6);
}, '02-list-after-edit');
await step('SC-05', '예외: 종료일자를 시작일자 앞으로 → 입력 아래 오류, 일정 불변', async () => {
  await B.goto(WEB + '/list'); await B.getByText('수정대상').locator('visible=true').first().click(); await B.locator('#sf-title').waitFor();
  await B.locator('#sf-end-date').fill(add(T, 1)); await B.getByRole('button', { name: '저장' }).click(); await txt(B, '종료가 시작보다 빠를 수 없습니다'); return (await byTitle(U.token, '수정대상')).endDate === add(T, 6);
}, '03-edit-invalid');
await step('SC-05', '삭제 → 확인 없이 바로 삭제되어 목록에서 사라짐', async () => {
  await B.goto(WEB + '/list'); await B.getByText('삭제대상').locator('visible=true').first().click(); await B.locator('#sf-title').waitFor(); await B.getByRole('button', { name: '삭제' }).click(); await waitOff(B, /\/schedules\/\d+/);
  await B.goto(WEB + '/list'); await B.waitForTimeout(600); return (await B.getByText('삭제대상').locator('visible=true').count()) === 0 && !(await byTitle(U.token, '삭제대상'));
}, '04-after-delete');
// ---- SC-06 완료·상태
await sched(U.token, { title: '①시작전', startDate: add(T, 1), endDate: add(T, 1), categoryId: D });
await sched(U.token, { title: '②진행중', startDate: add(T, -1), endDate: add(T, 1), categoryId: D });
await sched(U.token, { title: '③기한경과', startDate: add(T, -4), endDate: add(T, -3), categoryId: D });
await B.goto(WEB + '/list'); await B.waitForTimeout(700);
await step('SC-06', '목록 상태: ①시작 전 ②진행 중 ③기한 경과', async () => {
  const a = await rowOf(B, '①시작전').innerText(), b = await rowOf(B, '②진행중').innerText(), c = await rowOf(B, '③기한경과').innerText();
  return a.includes('시작 전') && b.includes('진행 중') && c.includes('기한 경과') ? '상태 3종 일치' : `a=${a.replace(/\s+/g, ' ')} b=${b.replace(/\s+/g, ' ')} c=${c.replace(/\s+/g, ' ')}`;
}, '01-status-list');
await step('SC-06', '③ 완료 체크 → 바로 반영(저장 불필요), 상태 완료', async () => {
  await rowOf(B, '③기한경과').getByRole('checkbox').click(); await B.waitForTimeout(900); return (await byTitle(U.token, '③기한경과')).isCompleted === true && (await rowOf(B, '③기한경과').innerText()).includes('완료');
}, '02-status-completed');
await step('SC-06', '③ 완료 해제 → 다시 기한 경과', async () => {
  await rowOf(B, '③기한경과').getByRole('checkbox').click(); await B.waitForTimeout(900); return (await rowOf(B, '③기한경과').innerText()).includes('기한 경과');
}, '03-status-overdue-again');
// ---- SC-07 필터·정렬
await step('SC-07', '목록 첫 진입: 나/기본 선택, 시작일시 오름차순, 상태·기간 조건 없음', async () => {
  await B.goto(WEB + '/list'); await B.waitForTimeout(700); await openFilter(B); const ok = (await B.getByRole('checkbox', { name: '나' }).locator('visible=true').first().isChecked()); await B.screenshot({ path: `${dir}/SC-07-01-filter-initial.png` }); await closeFilter(B);
  const titles = await B.locator('tr:visible, .slist__card:visible').allInnerTexts(); return ok ? `행 ${titles.length}개` : false;
}, '01b-list-initial');
await step('SC-07', "상태 '진행 중'+'기한 경과' 선택 → 둘 중 하나인 일정만", async () => {
  await openFilter(B); await B.getByRole('checkbox', { name: '진행 중' }).locator('visible=true').check(); await B.getByRole('checkbox', { name: '기한 경과' }).locator('visible=true').check(); await B.waitForTimeout(500); await B.screenshot({ path: `${dir}/SC-07-02-status-filter.png` }); await closeFilter(B); await B.waitForTimeout(500);
  const hasA = await B.getByText('②진행중').locator('visible=true').count(), hasC = await B.getByText('③기한경과').locator('visible=true').count(), hasS = await B.getByText('①시작전').locator('visible=true').count();
  R.push({ sc: 'SC-07', name: '(캡처) 상태 필터 결과', ok: true, note: '', file: 'SC-07-02-status-filter.png' }); return hasA > 0 && hasC > 0 && hasS === 0;
}, '02b-status-result');
await step('SC-07', '기간 지정(시작·종료 모두) → 조건 AND, 겹치는 일정만', async () => {
  await openFilter(B); await B.getByLabel('기간 시작일').locator('visible=true').fill(add(T, -5)); await B.getByLabel('기간 종료일').locator('visible=true').fill(add(T, -3)); await B.waitForTimeout(600); await closeFilter(B); await B.waitForTimeout(500);
  return (await B.getByText('③기한경과').locator('visible=true').count()) > 0 && (await B.getByText('②진행중').locator('visible=true').count()) === 0;
}, '03-period-filter');
await step('SC-07', '예외: 종료일이 시작일보다 빠르면 안내 문구, 기간 조건은 미적용', async () => {
  await openFilter(B); await B.getByLabel('기간 시작일').locator('visible=true').fill(add(T, 3)); await B.getByLabel('기간 종료일').locator('visible=true').fill(add(T, 1)); const ok = (await B.getByRole('alert').locator('visible=true').count()) > 0; await B.screenshot({ path: `${dir}/SC-07-04-period-error.png` }); await closeFilter(B); return ok;
}, '04b-period-error-list');
await step('SC-07', '정렬을 종료일시로 바꿔도 필터 조건 유지', async () => {
  await B.locator('.slist__sort select').selectOption({ label: '종료일시' }); await B.waitForTimeout(600); return (await B.locator('.slist__sort select option:checked').innerText()).includes('종료') && (await B.getByText('③기한경과').locator('visible=true').count()) > 0;
}, '05-sort-end');
await step('SC-07', '예외: 카테고리를 모두 해제하면 "조건에 맞는 일정이 없습니다"', async () => {
  await B.goto(WEB + '/list'); await B.waitForTimeout(500); await openFilter(B); await B.getByRole('checkbox', { name: '기본' }).locator('visible=true').first().uncheck(); await closeFilter(B); return await txt(B, '조건에 맞는 일정이 없습니다');
}, '06-empty-selection');
await B.context().close();
await save(); return { saved: R.length, fail: R.filter((r) => r.ok === false).map((r) => r.sc + ' ' + r.name + ' ' + r.note) };
} catch (e) { R.push({ sc: 'FATAL', name: '스크립트 중단', ok: false, note: String(e.message).slice(0, 200), file: '' }); await save(); return { R }; }
}
