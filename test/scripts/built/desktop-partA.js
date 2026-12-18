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
const save = async () => { try { await fetch(`http://127.0.0.1:3999/save?vp=${VP}&part=partA`, { method: 'POST', body: JSON.stringify(R) }); } catch (e) {} };
try {
const A = await mk(); cur = A; const email = `e2e-${VP}-a-${RUN}@example.com`;
await step('SC-01', '로그인 화면 표시(WF-01), 가로 스크롤 없음', async () => { await A.goto(WEB + '/login'); await A.getByRole('tab', { name: '로그인' }).waitFor(); return await noHScroll(A); }, '01-login');
await step('SC-01', '가입 → 로그인 탭으로 전환되고 완료 문구 표시', async () => {
  await A.getByRole('tab', { name: '가입' }).click(); await A.locator('input[type=email]').fill(email); await A.locator('input[type=password]').fill(PW);
  await A.locator('button[type=submit]').click(); await txt(A, '가입이 완료되었습니다'); return (await A.getByRole('tab', { name: '로그인' }).getAttribute('aria-selected')) === 'true';
}, '02-signup-done');
await step('SC-01', '예외: 이미 가입된 이메일 거부', async () => {
  await A.getByRole('tab', { name: '가입' }).click(); await A.locator('input[type=email]').fill(email); await A.locator('input[type=password]').fill(PW);
  await A.locator('button[type=submit]').click(); return await txt(A, '이미 가입된 이메일입니다');
}, '03-signup-duplicate');
await step('SC-01', '예외: 7자 비밀번호 거부', async () => {
  await A.locator('input[type=email]').fill(`short-${RUN}-${VP}@example.com`); await A.locator('input[type=password]').fill('1234567');
  await A.locator('button[type=submit]').click(); await A.waitForTimeout(700); return (await A.locator('[role=alert], .field__error, .login__error, .error').count()) > 0 || (await A.getByText('8자').count()) > 0;
}, '04-signup-short-password');
await step('SC-01', '로그인 → 캘린더(월뷰)가 첫 화면', async () => { await loginUI(A, email); await A.waitForURL(/\/calendar/); await A.waitForTimeout(600); return await noHScroll(A); }, '05-first-calendar');
await step('SC-01', "'기본' 카테고리가 이미 있다", async () => { await A.goto(WEB + '/categories'); await txt(A, '기본'); return await noHScroll(A); }, '06-categories-default');
await step('SC-02', '예외: 잘못된 비밀번호 거부', async () => {
  const B = await mk(); cur = B; await B.goto(WEB + '/login'); await B.locator('input[type=email]').fill(email); await B.locator('input[type=password]').fill('wrong-pass-123');
  await B.locator('button[type=submit]').click(); const ok = await txt(B, '이메일 또는 비밀번호가 올바르지 않습니다'); await B.screenshot({ path: `${dir}/SC-02-01-login-wrong.png` }); R.push({ sc: 'SC-02', name: '(캡처) 잘못된 비밀번호', ok, note: '', file: 'SC-02-01-login-wrong.png' });
  await B.locator('input[type=email]').fill('nobody@example.com'); await B.locator('button[type=submit]').click(); await B.waitForTimeout(600); const same = await txt(B, '이메일 또는 비밀번호가 올바르지 않습니다'); await B.context().close(); cur = A; return ok && same ? '없는 이메일도 같은 문구' : false;
});
await step('SC-02', '비로그인으로 /list 직접 접근 → 로그인 화면, 로그인 후 원래 화면으로', async () => {
  const B = await mk(); cur = B; await B.goto(WEB + '/list'); await B.waitForURL(/\/login/); await B.screenshot({ path: `${dir}/SC-02-02-redirect-login.png` });
  R.push({ sc: 'SC-02', name: '(캡처) 비로그인 /list 접근', ok: true, note: '', file: 'SC-02-02-redirect-login.png' });
  await B.locator('input[type=email]').fill(email); await B.locator('input[type=password]').fill(PW); await B.locator('button[type=submit]').click(); await B.waitForURL(/\/list/); const ok = /\/list/.test(B.url());
  for (const u of ['/categories', '/share']) { const C = await mk(); await C.goto(WEB + u); await C.waitForURL(/\/login/); await C.context().close(); }
  await B.context().close(); cur = A; return ok;
});
await step('SC-02', '새로고침해도 로그인 유지(리프레시 토큰)', async () => { await A.goto(WEB + '/list'); await A.waitForLoadState('networkidle'); await A.waitForTimeout(800); await A.reload(); await A.waitForTimeout(900); return /\/list/.test(A.url()); }, '07-reload-keeps-login');
await step('SC-02', '엣지: 이동 직후(갱신 요청이 끝나기 전) 즉시 새로고침해도 로그인 유지', async () => { const B = await mk(); await loginUI(B, email); for (let i = 0; i < 4; i++) { await B.goto(WEB + '/list', { waitUntil: 'commit' }); await B.reload({ waitUntil: 'commit' }); } await B.waitForTimeout(1500); const ok = /\/list/.test(B.url()); cur = B; await B.screenshot({ path: `${dir}/SC-02-08-rapid-reload.png` }); R.push({ sc: 'SC-02', name: '(캡처) 빠른 연속 새로고침 뒤', ok, note: ok ? '' : '로그인 화면으로 이동함', file: 'SC-02-08-rapid-reload.png' }); await B.context().close(); cur = A; return ok; });
await step('SC-02', '리프레시 토큰이 폐기/위조된 상태 → 로그인 화면', async () => {
  const B = await mk(); await loginUI(B, email); await B.evaluate(() => localStorage.setItem('tcalendar.refreshToken', 'bogus.token.value')); await B.reload(); await B.waitForURL(/\/login/, { timeout: 8000 }); await B.context().close(); return true;
});
skip('SC-02', '액세스 토큰 만료 후 자동 갱신(3), 두 탭 동시 갱신', '액세스 토큰 수명이 15분이라 UI에서 만료를 만들 수 없음. 이전 세션에서 JWT_ACCESS_TTL=5s 임시 서버로 확인했고 백엔드 e2e가 검증함');
await step('SC-02', '한 기기 로그아웃 → 그 기기만 로그인 화면, 다른 기기는 유지', async () => {
  const B = await mk(); await loginUI(B, email); const C = await mk(); await loginUI(C, email);
  await B.getByRole('button', { name: '로그아웃' }).click(); await B.waitForURL(/\/login/); await B.screenshot({ path: `${dir}/SC-02-03-after-logout.png` });
  R.push({ sc: 'SC-02', name: '(캡처) 로그아웃 후 로그인 화면', ok: true, note: '', file: 'SC-02-03-after-logout.png' });
  await C.goto(WEB + '/list'); await C.waitForTimeout(800); const keep = /\/list/.test(C.url()); await B.context().close(); await C.context().close(); return keep;
});
// ---- SC-03 카테고리
const U = await seed('b'); const B = await mk(); cur = B; await loginUI(B, U.email); await B.goto(WEB + '/categories');
const addCat = async (name) => { await B.getByLabel('새 카테고리 이름').fill(name); await B.getByRole('button', { name: '추가', exact: true }).click(); };
await step('SC-03', "'업무' 카테고리 추가", async () => { await addCat('업무'); await txt(B, '업무'); return await noHScroll(B); }, '01-category-added');
await step('SC-03', '예외: 같은 이름 거부', async () => { await addCat('업무'); return await txt(B, '이미 있는 이름입니다'); }, '02-category-duplicate');
await step('SC-03', '예외: 31자 이름 거부', async () => { await B.getByLabel('새 카테고리 이름').fill('가'.repeat(31)); await B.getByRole('button', { name: '추가', exact: true }).click(); await B.waitForTimeout(600); return (await B.getByText('가'.repeat(31)).count()) === 0; }, '03-category-too-long');
await step('SC-03', "'기본' 행은 (수정, 삭제 불가)", async () => txt(B, '수정, 삭제 불가'));
const list = (await api('GET', '/categories', U.token)).b; const work = list.find((c) => c.name === '업무');
await sched(U.token, { title: '업무일정1', startDate: T, endDate: T, categoryId: work.id }); await sched(U.token, { title: '업무일정2', startDate: add(T, 1), endDate: add(T, 1), categoryId: work.id });
await step('SC-03', "'업무' → '회사' 이름 수정", async () => {
  await B.reload(); await B.locator('.category-row').filter({ hasText: '업무' }).first().waitFor(); const idx = (await B.locator('.category-row').allInnerTexts()).findIndex((t) => t.includes('업무')); const row = B.locator('.category-row').nth(idx); await row.getByRole('button', { name: '수정' }).click();
  await row.locator('input').fill('회사'); await row.getByRole('button', { name: '저장' }).click(); await txt(B, '회사'); return (await B.getByText('업무', { exact: true }).count()) === 0;
}, '04-category-renamed');
await step('SC-03', "'회사' 삭제 → 일정 2개는 '기본'으로, 수가 줄지 않음", async () => {
  const row = B.locator('.category-row').filter({ hasText: '회사' }).first(); await row.getByRole('button', { name: '삭제' }).click(); await B.waitForTimeout(900);
  await B.goto(WEB + '/list'); await txt(B, '업무일정1'); await txt(B, '업무일정2'); const n = await B.getByText('회사', { exact: true }).count(); return n === 0 ? '일정 2개 유지, 회사 카테고리 없음' : false;
}, '05-category-deleted-moved');
// ---- SC-04 일정 등록
const fillForm = async (p, o) => {
  if (o.title !== undefined) await p.locator('#sf-title').fill(o.title); if (o.start) await p.locator('#sf-start-date').fill(o.start); if (o.end) await p.locator('#sf-end-date').fill(o.end);
  if (o.st !== undefined) await p.locator('#sf-start-time').fill(o.st); if (o.et !== undefined) await p.locator('#sf-end-time').fill(o.et); if (o.cat) await p.locator('#sf-category').selectOption({ label: o.cat });
};
await step('SC-04', '일정 등록 화면(WF-05), 오늘 날짜와 기본 카테고리 선택', async () => { await B.goto(WEB + '/schedules/new'); await B.locator('#sf-title').waitFor(); const v = await B.locator('#sf-start-date').inputValue(); const c = await B.locator('#sf-category option:checked').innerText(); return v === T && c.includes('기본') ? `${v}, ${c}` : false; }, '01-form-empty');
await step('SC-04', '종일 일정 저장 → 이전 화면으로, 목록에 표시', async () => { await fillForm(B, { title: '종일회의', start: T, end: T }); await B.getByRole('button', { name: '저장' }).click(); await B.waitForURL((u) => !/schedules\/new/.test(u.pathname), { timeout: 6000 }); await B.goto(WEB + '/list'); return await txt(B, '종일회의'); }, '02-list-after-create');
await step('SC-04', '예외: 시작시간만 입력 거부', async () => { await B.goto(WEB + '/schedules/new'); await fillForm(B, { title: '시간오류', st: '10:00' }); await B.getByRole('button', { name: '저장' }).click(); return await txt(B, '시작시간과 종료시간은 둘 다 입력하거나 둘 다 비워 주세요'); }, '03-form-time-pair-error');
await step('SC-04', '예외: 종료일자가 시작일자보다 빠르면 거부', async () => { await fillForm(B, { st: '', title: '날짜오류', start: add(T, 2), end: T }); await B.getByRole('button', { name: '저장' }).click(); return await txt(B, '종료가 시작보다 빠를 수 없습니다'); }, '04-form-end-before-start');
await step('SC-04', '10:00~10:00(같은 시각)은 허용', async () => { await B.goto(WEB + '/schedules/new'); await fillForm(B, { title: '같은시각', start: T, end: T, st: '10:00', et: '10:00' }); await B.getByRole('button', { name: '저장' }).click(); await B.waitForURL((u) => !/schedules\/new/.test(u.pathname), { timeout: 6000 }); return true; });
await step('SC-04', '시간 일정(10:00~11:00) 저장', async () => { await B.goto(WEB + '/schedules/new'); await fillForm(B, { title: '시간회의', start: add(T, 1), end: add(T, 1), st: '10:00', et: '11:00' }); await B.getByRole('button', { name: '저장' }).click(); await B.waitForURL((u) => !/schedules\/new/.test(u.pathname)); await B.goto(WEB + '/list'); return await txt(B, '시간회의'); });
await A.context().close(); await B.context().close();
await save(); return { saved: R.length, fail: R.filter((r) => r.ok === false).map((r) => r.sc + " " + r.name + " " + r.note), user: U.email };
} catch (e) { R.push({ sc: 'FATAL', name: '스크립트 중단', ok: false, note: String(e.message).slice(0, 200), file: '' }); await save(); return { R }; }
}
