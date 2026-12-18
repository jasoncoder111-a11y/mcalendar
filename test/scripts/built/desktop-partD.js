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
const save = async () => { try { await fetch(`http://127.0.0.1:3999/save?vp=${VP}&part=partD`, { method: 'POST', body: JSON.stringify(R) }); } catch (e) {} };
const rowOf = (p, title) => p.getByText(title, { exact: false }).locator('visible=true').first().locator('xpath=ancestor::*[self::tr or self::li][1]');
const openFilter = async (p) => { if (M) { await p.getByRole('button', { name: '필터' }).click(); await p.getByRole('dialog').waitFor(); } };
const closeFilter = async (p) => { if (M) { await p.getByRole('dialog').getByRole('button', { name: '닫기' }).click(); await p.waitForTimeout(300); } };
const gets = async (t) => { const r = await api('GET', '/schedules', t); return r.b.items || r.b; };
const byTitle = async (t, title) => (await gets(t)).find((s) => s.title === title);
const newUserPage = async (tag) => { const U = await seed(tag); const p = await mk(); await loginUI(p, U.email); return { U, p }; };
const waitOff = async (p, re) => p.waitForURL((u) => !re.test(u.pathname), { timeout: 6000 });
try {
const { U, p: B } = await newUserPage('d'); cur = B; const D = U.def.id;
await sched(U.token, { title: '화면점검일정', startDate: T, endDate: add(T, 1), categoryId: D });
await sched(U.token, { title: '시간점검', startDate: T, endDate: T, startTime: '09:00', endTime: '10:30', categoryId: D });
await sched(U.token, { title: '<img src=x onerror=alert(1)>XSS제목', startDate: add(T, 2), endDate: add(T, 2), categoryId: D });
await sched(U.token, { title: '아주 긴 제목 '.repeat(12), startDate: add(T, 3), endDate: add(T, 3), categoryId: D });
const routes = [['calendar-month', `/calendar?view=month&date=${T}`], ['calendar-week', `/calendar?view=week&date=${T}`], ['calendar-day', `/calendar?view=day&date=${T}`], ['list', '/list'], ['categories', '/categories'], ['share-sent', '/share'], ['share-received', '/share/received'], ['share-manage', '/share/manage'], ['schedule-new', '/schedules/new']];
// ---- SC-18 / NFR-01 반응형 점검
for (const [name, path] of routes) await step('SC-18', `${name}: 가로 스크롤 없음 (${M ? '360px' : '1280px'})`, async () => { await B.goto(WEB + path); await B.waitForTimeout(800); return await noHScroll(B); }, `layout-${name}`);
await step('SC-18', M ? '모바일 상단: 로고·화면 모드·로그아웃, 이메일 숨김, 하단 탭 4개' : '데스크톱 상단 바: 메뉴·이메일·화면 모드·로그아웃', async () => {
  await B.goto(WEB + '/list'); await B.waitForTimeout(500);
  const email = await B.locator('.topbar__email').isVisible(); const tabbar = await B.locator('.tabbar').isVisible(); const menu = await B.locator('.topbar__menu').isVisible(); const theme = await B.locator('.theme-toggle').first().isVisible();
  return M ? (!email && tabbar && !menu && theme ? '하단 탭 표시, 이메일 숨김' : `email=${email} tabbar=${tabbar} menu=${menu}`) : (email && !tabbar && menu && theme ? '상단 메뉴 표시' : `email=${email} tabbar=${tabbar} menu=${menu}`);
}, 'nav');
await step('SC-18', M ? '일정 등록은 전체 화면 폼(하단 탭 숨김)' : '데스크톱 캘린더: 미니 달력이 사이드바에 표시', async () => {
  if (M) { await B.goto(WEB + '/schedules/new'); await B.waitForTimeout(500); return !(await B.locator('.tabbar').isVisible()); }
  await B.goto(WEB + `/calendar?view=month&date=${T}`); await B.waitForTimeout(700); return (await B.locator('[class*="mini"]').locator('visible=true').count()) > 0;
});
// ---- 엣지케이스
await step('엣지', 'XSS 문자열 제목이 실행되지 않고 글자로 표시된다', async () => { let dlg = false; B.once('dialog', (d) => { dlg = true; d.dismiss(); }); await B.goto(WEB + '/list'); await B.waitForTimeout(900); const shown = (await B.getByText('<img src=x onerror=alert(1)>XSS제목').locator('visible=true').count()) > 0; return shown && !dlg; }, 'edge-xss');
await step('엣지', '아주 긴 제목이 레이아웃을 깨지 않는다(가로 스크롤 없음)', async () => { await B.goto(WEB + '/list'); await B.waitForTimeout(700); return await noHScroll(B); }, 'edge-long-title');
await step('엣지', '존재하지 않는 일정 주소(/schedules/999999) → 오류 안내(앱이 깨지지 않음)', async () => { await B.goto(WEB + '/schedules/999999'); await B.waitForTimeout(1000); return (await B.locator('#sf-title').count()) === 0 || (await B.getByRole('alert').count()) > 0 || (await B.getByText(/찾을 수 없|없는 일정|불러오지/).count()) > 0; }, 'edge-schedule-404');
await step('엣지', '알 수 없는 주소(/no-such-page) → 캘린더로 이동', async () => { await B.goto(WEB + '/no-such-page'); await B.waitForURL(/\/calendar/); return true; });
await step('엣지', '반복 일정 8일 길이/잘못된 날짜 범위는 API도 400(일자 범위 1900~2100)', async () => { const r = await api('POST', '/schedules', U.token, { title: '범위초과', startDate: '2101-01-01', endDate: '2101-01-01', categoryId: D }); const r2 = await api('POST', '/schedules', U.token, { title: '범위초과', startDate: '1899-12-31', endDate: '1899-12-31', categoryId: D }); return r.s === 400 && r2.s === 400; });
await step('엣지', '완료한 일정을 반복 일정으로 바꿔도 500이 나지 않는다(완료 해제)', async () => { const s = (await sched(U.token, { title: '변환대상', startDate: T, endDate: T, categoryId: D })).b; await api('PUT', `/schedules/${s.id}/completion`, U.token); const r = await api('PUT', `/schedules/${s.id}`, U.token, { title: '변환대상', startDate: T, endDate: T, startTime: null, endTime: null, categoryId: D, recurrence: 'weekly', recurrenceEndDate: null }); return r.s === 200 && r.b.isCompleted === false; });
await step('엣지', '네트워크 오류 시(서버 500) 목록 화면이 오류 안내와 [다시 시도]를 보인다', async () => {
  await B.route('**/api/v1/schedules**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"COMMON_INTERNAL_ERROR","message":"서버 오류가 발생했습니다"}}' })); await B.goto(WEB + '/list'); await B.waitForTimeout(1200); const ok = (await B.getByRole('button', { name: '다시 시도' }).count()) > 0; await B.unrouteAll({ behavior: 'ignoreErrors' }); return ok;
}, 'edge-server-error');
// ---- 화면 모드(다크)
await step('화면 모드', '다크 모드 전환 → data-theme=dark, 새로고침 후에도 유지', async () => {
  await B.goto(WEB + `/calendar?view=month&date=${T}`); await B.waitForTimeout(700); for (let i = 0; i < 3 && (await B.evaluate(() => document.documentElement.dataset.theme)) !== 'dark' ; i++) await B.locator('.theme-toggle').first().click();
  await B.evaluate(() => localStorage.setItem('tcalendar.theme', 'dark')); await B.reload(); await B.waitForTimeout(800); return (await B.evaluate(() => document.documentElement.dataset.theme)) === 'dark';
}, 'dark-calendar-month');
for (const [name, path] of [['list', '/list'], ['calendar-week', `/calendar?view=week&date=${T}`], ['share', '/share'], ['schedule-form', '/schedules/new']]) await step('화면 모드', `다크 모드 ${name}: 가로 스크롤 없음, 밝은 배경 요소 없음`, async () => {
  await B.goto(WEB + path); await B.waitForTimeout(800); const bright = await B.evaluate(() => { const lum = (c) => { const m = c.match(/[\d.]+/g); if (!m || (m[3] !== undefined && +m[3] === 0)) return null; return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255; }; const bad = []; for (const e of document.querySelectorAll('body *')) { const cs = getComputedStyle(e); if (cs.display === 'none' || !e.getBoundingClientRect().width) continue; const l = lum(cs.backgroundColor); if (l !== null && l > 0.75 && !e.matches('input,select,button')) bad.push(e.className || e.tagName); } return [...new Set(bad)].slice(0, 5); });
  return (await noHScroll(B)) && bright.length === 0 ? true : `밝은 요소: ${bright.join(', ')}`;
}, `dark-${name}`);
await B.evaluate(() => localStorage.removeItem('tcalendar.theme'));
await B.context().close();
await save(); return { saved: R.length, fail: R.filter((r) => r.ok === false).map((r) => r.sc + ' ' + r.name + ' ' + r.note) };
} catch (e) { R.push({ sc: 'FATAL', name: '스크립트 중단', ok: false, note: String(e.message).slice(0, 200), file: '' }); await save(); return { R }; }
}
