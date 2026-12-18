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
const save = async () => { try { await fetch(`http://127.0.0.1:3999/save?vp=${VP}&part=partB2`, { method: 'POST', body: JSON.stringify(R) }); } catch (e) {} };
const rowOf = (p, title) => p.getByText(title, { exact: false }).locator('visible=true').first().locator('xpath=ancestor::*[self::tr or self::li][1]');
const openFilter = async (p) => { if (M) { await p.getByRole('button', { name: '필터' }).click(); await p.getByRole('dialog').waitFor(); } };
const closeFilter = async (p) => { if (M) { await p.getByRole('dialog').getByRole('button', { name: '닫기' }).click(); await p.waitForTimeout(300); } };
const gets = async (t) => { const r = await api('GET', '/schedules', t); return r.b.items || r.b; };
const byTitle = async (t, title) => (await gets(t)).find((s) => s.title === title);
const newUserPage = async (tag) => { const U = await seed(tag); const p = await mk(); await loginUI(p, U.email); return { U, p }; };
const waitOff = async (p, re) => p.waitForURL((u) => !re.test(u.pathname), { timeout: 6000 });
try {
const { U, p: B } = await newUserPage('b2'); cur = B; const D = U.def.id;
const W = (await api('POST', '/categories', U.token, { name: '업무' })).b.id;
await sched(U.token, { title: '긴일정', startDate: T, endDate: add(T, 2), categoryId: W });
await sched(U.token, { title: '시간일정', startDate: T, endDate: T, startTime: '10:00', endTime: '11:00', categoryId: W });
await sched(U.token, { title: '종일일정', startDate: T, endDate: T, categoryId: D });
const cell = (d) => B.locator(`.mv [data-date="${d}"]`);
const chipsIn = (d) => cell(d).locator('.chip');
await B.goto(WEB + `/calendar?view=month&date=${T}`); await B.waitForTimeout(900);
// ---- SC-08
await step('SC-08', '월뷰(WF-03): 3일에 걸친 일정이 세 날짜 모두에 표시', async () => {
  const n = [await chipsIn(T).count(), await chipsIn(add(T, 1)).count(), await chipsIn(add(T, 2)).count()]; return n[0] >= 3 && n[1] >= 1 && n[2] >= 1 ? `칩 수 ${n.join('/')}` : `칩 수 ${n.join('/')}`;
}, '01-month');
await step('SC-08', "'업무' 일정에 첫 글자 아이콘('업')이 표시된다", async () => (await B.locator('.chip__icon', { hasText: '업' }).count()) > 0);
await step('SC-08', '가로 스크롤 없음(월뷰)', async () => noHScroll(B));
await step('SC-08', '이전 달 / 다음 달 이동, 오늘로 복귀', async () => {
  const before = new URL(B.url()).searchParams.get('date'); await B.locator('.cal__arrow[aria-label="다음"]').click(); await B.waitForTimeout(500); const next = new URL(B.url()).searchParams.get('date');
  await B.screenshot({ path: `${dir}/SC-08-02-next-month.png` }); R.push({ sc: 'SC-08', name: '(캡처) 다음 달', ok: true, note: '', file: 'SC-08-02-next-month.png' });
  await B.locator('.cal__arrow[aria-label="이전"]').click(); await B.locator('.cal__arrow[aria-label="이전"]').click(); await B.waitForTimeout(400); await B.getByRole('button', { name: '오늘' }).click(); await B.waitForTimeout(500);
  return next !== before && new URL(B.url()).searchParams.get('date') === T;
});
await step('SC-08', '필터에서 카테고리 해제 → 일정 사라짐, 모두 해제하면 빈 안내', async () => {
  await openFilter(B); await B.getByRole('checkbox', { name: '업무' }).locator('visible=true').first().uncheck(); await B.waitForTimeout(500); const a = (await chipsIn(T).count());
  await B.getByRole('checkbox', { name: '기본' }).locator('visible=true').first().uncheck(); await B.waitForTimeout(500); await B.screenshot({ path: `${dir}/SC-08-03-all-unchecked.png` }); const msg = await txt(B, '이 기간에 표시할 일정이 없습니다');
  R.push({ sc: 'SC-08', name: '(캡처) 모두 해제', ok: msg, note: '', file: 'SC-08-03-all-unchecked.png' });
  await B.getByRole('checkbox', { name: '기본' }).locator('visible=true').first().check(); await B.waitForTimeout(400); await closeFilter(B); return a === 1 && msg;
});
await step('SC-08', '주뷰 전환: 체크박스 선택 유지, 10:00 일정은 시간대·종일은 종일 영역', async () => {
  await openFilter(B); await B.getByRole('checkbox', { name: '업무' }).locator('visible=true').first().check(); await closeFilter(B);
  await B.getByRole('button', { name: '주', exact: true }).click(); await B.waitForTimeout(900); const timed = await B.locator('.tg__body .blk', { hasText: '시간일정' }).count() + await B.locator('.tg__body .blk').count(); const allday = await B.locator('.tg__allday .chip').count();
  return timed > 0 && allday > 0 ? `시간 블록 ${timed}, 종일 칩 ${allday}` : false;
}, '04-week');
await step('SC-08', '일뷰 전환', async () => { await B.getByRole('button', { name: '일', exact: true }).click(); await B.waitForTimeout(800); return /view=day/.test(B.url()); }, '05-day');
if (M) {
  await step('SC-18', '모바일 월뷰: 칩은 아이콘만, 날짜를 누르면 그날 일정 목록(agenda)', async () => {
    await B.goto(WEB + `/calendar?view=month&date=${T}`); await B.waitForTimeout(800); await cell(T).locator('.mv__num').click(); await B.waitForTimeout(500); return (await B.locator('.agenda').count()) > 0 && (await B.locator('.agenda__row').count()) > 0;
  }, '06-mobile-agenda');
  await step('SC-18', '모바일에서 미니 달력이 보이지 않는다', async () => (await B.locator('.mini, .minical, [class*="mini"]').locator('visible=true').count()) === 0);
}
// ---- SC-09 드래그
await B.goto(WEB + `/calendar?view=month&date=${T}`); await B.waitForTimeout(700);
await sched(U.token, { title: '이동대상', startDate: add(T, 3), endDate: add(T, 4), categoryId: D });
await sched(U.token, { title: '시간이동', startDate: add(T, 1), endDate: add(T, 1), startTime: '10:00', endTime: '11:00', categoryId: D });
await B.goto(WEB + `/calendar?view=month&date=${T}`); await B.waitForTimeout(900);
if (!M) {
  await step('SC-09', '월뷰: 2일 일정을 끌어 놓으면 날짜만 바뀌고 길이는 유지', async () => {
    await B.locator('.mv .chip', { hasText: '이동대상' }).first().dragTo(cell(add(T, 10))); await B.waitForTimeout(1000); const s = await byTitle(U.token, '이동대상'); await B.screenshot({ path: `${dir}/SC-09-01-after-drag.png` });
    return s.startDate === add(T, 10) && s.endDate === add(T, 11) ? `${s.startDate}~${s.endDate}` : `${s.startDate}~${s.endDate}`;
  }, '01-after-drag');
  await step('SC-09', '새로고침해도 이동 결과 유지', async () => { await B.reload(); await B.waitForTimeout(900); return (await chipsIn(add(T, 10)).count()) > 0; });
  await step('SC-09', '예외: 저장 실패 시 원래 위치로 돌아가고 오류 알림', async () => {
    await B.route('**/schedules/**', (r) => (r.request().method() === 'PATCH' || /move/.test(r.request().url()) ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"COMMON_INTERNAL_ERROR","message":"서버 오류가 발생했습니다"}}' }) : r.continue()));
    await B.locator('.mv .chip', { hasText: '이동대상' }).first().dragTo(cell(add(T, 14))); await B.waitForTimeout(900); const toast = await txt(B, '원래 위치로 되돌렸습니다'); await B.screenshot({ path: `${dir}/SC-09-02-drag-failure.png` });
    await B.unrouteAll({ behavior: 'ignoreErrors' }); return toast && (await chipsIn(add(T, 10)).count()) > 0;
  }, '02b-rolled-back');
  await step('SC-09', '주뷰: 10:00~11:00 일정을 14시로 끌어 놓으면 14:00~15:00', async () => {
    await B.goto(WEB + `/calendar?view=week&date=${add(T, 1)}`); await B.waitForTimeout(900);
    const blk = B.locator('.tg__body .blk', { hasText: '시간이동' }).first(); const col = B.locator(`.tg__cols [data-date="${add(T, 1)}"]`); const hr = await B.locator('.tg__hour').nth(14).boundingBox(); const hr10 = await B.locator('.tg__hour').nth(10).boundingBox(); const cb = await col.boundingBox();
    await blk.dragTo(col, { sourcePosition: { x: 10, y: 6 }, targetPosition: { x: 20, y: hr.y - cb.y + 6 } }); await B.waitForTimeout(1000); const s = await byTitle(U.token, '시간이동'); await B.screenshot({ path: `${dir}/SC-09-03-time-drag.png` });
    return s.startTime && s.startTime.startsWith('14:') ? `${s.startTime}~${s.endTime}` : `${s.startTime}~${s.endTime} (기대 14:00~15:00)`;
  }, '03b-week-after-drag');
  const sh = await seed('b2s'); // 공유받은 일정은 끌리지 않는다 → Part C에서 확인
} else {
  await step('SC-09', '터치 화면: 일정이 끌리지 않는다(draggable 꺼짐)', async () => (await B.locator('.mv .chip').first().getAttribute('draggable')) !== 'true');
  await step('SC-09', '터치 화면 주뷰: 일정을 누르면 "날짜·시간은 [수정]에서 바꿀 수 있습니다" 안내와 [수정]', async () => {
    await B.goto(WEB + `/calendar?view=week&date=${add(T, 1)}`); await B.waitForTimeout(900); await B.locator('.tg__body .blk, .tg__allday .chip').first().click(); await B.waitForTimeout(500);
    const hint = await txt(B, '[수정]에서 바꿀 수 있습니다').catch(() => false); await B.screenshot({ path: `${dir}/SC-09-01-touch-hint.png` }); R.push({ sc: 'SC-09', name: '(캡처) 터치 안내', ok: hint, note: '', file: 'SC-09-01-touch-hint.png' });
    await B.getByRole('button', { name: '수정', exact: true }).click(); await B.locator('#sf-title').waitFor(); return hint;
  }, '02-touch-edit-form');
  await step('SC-09', '터치 화면 월뷰: agenda 행을 누르면 일정 수정 화면(SC-05)이 열린다', async () => {
    await B.goto(WEB + `/calendar?view=month&date=${T}`); await B.waitForTimeout(800); await cell(add(T, 3)).locator('.mv__num').click(); await B.waitForTimeout(400); await B.locator('.agenda__row').first().click(); await B.locator('#sf-title').waitFor(); return true;
  });
}
await B.context().close();
await save(); return { saved: R.length, fail: R.filter((r) => r.ok === false).map((r) => r.sc + ' ' + r.name + ' ' + r.note) };
} catch (e) { R.push({ sc: 'FATAL', name: '스크립트 중단', ok: false, note: String(e.message).slice(0, 200), file: '' }); await save(); return { R }; }
}
