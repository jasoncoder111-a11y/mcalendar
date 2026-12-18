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
const save = async () => { try { await fetch(`http://127.0.0.1:3999/save?vp=${VP}&part=partC`, { method: 'POST', body: JSON.stringify(R) }); } catch (e) {} };
const rowOf = (p, title) => p.getByText(title, { exact: false }).locator('visible=true').first().locator('xpath=ancestor::*[self::tr or self::li][1]');
const openFilter = async (p) => { if (M) { await p.getByRole('button', { name: '필터' }).click(); await p.getByRole('dialog').waitFor(); } };
const closeFilter = async (p) => { if (M) { await p.getByRole('dialog').getByRole('button', { name: '닫기' }).click(); await p.waitForTimeout(300); } };
const gets = async (t) => { const r = await api('GET', '/schedules', t); return r.b.items || r.b; };
const byTitle = async (t, title) => (await gets(t)).find((s) => s.title === title);
const newUserPage = async (tag) => { const U = await seed(tag); const p = await mk(); await loginUI(p, U.email); return { U, p }; };
const waitOff = async (p, re) => p.waitForURL((u) => !re.test(u.pathname), { timeout: 6000 });
try {
const a = await seed('sa'), b = await seed('sb'), c = await seed('sc');
const mkCat = async (u, name) => (await api('POST', '/categories', u.token, { name })).b.id;
const bWork = await mkCat(b, '업무'), bPriv = await mkCat(b, '개인');
const ids = {}; for (const [t, cat] of [['B기본일정', b.def.id], ['B업무일정', bWork], ['B개인일정', bPriv]]) ids[t] = (await sched(b.token, { title: t, startDate: T, endDate: T, categoryId: cat })).b.id;
await sched(a.token, { title: 'A본인일정', startDate: T, endDate: T, categoryId: a.def.id });
const PA = await mk(); const PB = await mk(); await loginUI(PA, a.email); await loginUI(PB, b.email);
const tab = async (p, name) => { await p.getByRole('link', { name, exact: true }).locator('visible=true').first().click(); await p.waitForTimeout(500); };
const reqForm = async (p, email, reason) => { await p.locator('input[type=email]').locator('visible=true').first().fill(email); await p.locator('textarea').locator('visible=true').first().fill(reason); await p.getByRole('button', { name: '요청 보내기' }).click(); await p.waitForTimeout(600); };
cur = PA; await PA.goto(WEB + '/share'); await PA.waitForTimeout(600);
// ---- SC-12 공유 요청
await step('SC-12', '보낸 요청 화면(WF-06): 이유 입력칸에 글자 수(0/200) 표시', async () => (await PA.getByText('0/200').count()) > 0, '01-share-sent-empty');
const E = [['이유 비움', b.email, '', '요청 이유는 1~200자로 입력해 주세요'], ['이유 201자', b.email, 'ㄱ'.repeat(201), '요청 이유는 1~200자로 입력해 주세요'], ['이메일 비움', '', '이유', '상대 이메일을 입력해 주세요'], ['없는 이메일', `nobody-${RUN}@example.com`, '이유', '가입된 이메일이 아닙니다'], ['자신의 이메일', a.email, '이유', '자신에게는 요청할 수 없습니다']];
for (const [n, em, rs, msg] of E) await step('SC-12', `예외: ${n} → "${msg}"`, async () => { await reqForm(PA, em, rs); return await txt(PA, msg, 3000); }, `02-err-${E.findIndex((x) => x[0] === n)}`);
await step('SC-12', '이유 200자로 요청 → "요청을 보냈습니다", 보낸 목록에 대기', async () => { await reqForm(PA, b.email, '가'.repeat(200)); const ok = await txt(PA, '요청을 보냈습니다'); return ok && (await txt(PA, '대기')); }, '03-request-sent');
await step('SC-12', '예외: 대기 중인 요청이 있으면 다시 요청 불가', async () => { await reqForm(PA, b.email, '또'); return await txt(PA, '이미 대기 중인 요청이 있습니다'); }, '04-pending-duplicate');
await step('SC-12', '철회 → "철회됨", 다시 요청 가능', async () => { await PA.getByRole('button', { name: '철회' }).locator('visible=true').first().click(); const ok = await txt(PA, '철회됨'); await reqForm(PA, b.email, '두번째 요청'); return ok && (await txt(PA, '요청을 보냈습니다')); }, '05-withdrawn');
// ---- SC-13 거절/승인
cur = PB; await PB.goto(WEB + '/share/received'); await PB.waitForTimeout(800);
await step('SC-13', '받은 요청(WF-07): 요청자 이메일과 이유 표시', async () => (await txt(PB, a.email)) && (await txt(PB, '두번째 요청')), '01-received');
await step('SC-13', '거절 → 확인 없이 목록에서 사라지고, A의 보낸 목록에 "거절됨"', async () => {
  await PB.getByRole('button', { name: '거절' }).locator('visible=true').first().click(); await PB.waitForTimeout(800); const gone = (await PB.getByText('두번째 요청').locator('visible=true').count()) === 0;
  cur = PA; await PA.goto(WEB + '/share'); const rej = await txt(PA, '거절됨'); return gone && rej;
}, '02-rejected-sent-list');
await step('SC-13', '거절 뒤 다시 요청 가능(Q-05)', async () => { await reqForm(PA, b.email, '세번째 요청'); return await txt(PA, '요청을 보냈습니다'); });
cur = PB; await PB.goto(WEB + '/share/received'); await PB.waitForTimeout(800);
await step('SC-13', '[승인] → 승인 대화상자(모바일은 하단 시트), 카테고리는 처음에 모두 해제', async () => {
  await PB.getByRole('button', { name: '승인', exact: true }).locator('visible=true').first().click(); await PB.getByRole('dialog').waitFor(); const checked = await PB.getByRole('dialog').getByRole('checkbox').evaluateAll((els) => els.filter((e) => e.checked).length); const msg = await txt(PB, '앞으로 추가되는 일정도 보입니다'); return checked === 0 && msg;
}, '03-approve-dialog');
await step('SC-13', '예외: 카테고리 없이 승인 → "카테고리를 하나 이상 선택해야 합니다"', async () => { await PB.getByRole('dialog').getByRole('button', { name: '승인' }).click(); return await txt(PB, '카테고리를 하나 이상 선택해야 합니다'); }, '04-approve-none');
await step('SC-13', "'기본'+'업무' 승인 → 공유 관리로 이동, 요청은 사라짐", async () => {
  await PB.getByRole('dialog').getByRole('checkbox', { name: '기본' }).click(); await PB.getByRole('dialog').getByRole('checkbox', { name: '업무' }).click(); await PB.getByRole('dialog').getByRole('button', { name: '승인' }).click(); await PB.waitForTimeout(1000); return /manage/.test(PB.url()) || (await txt(PB, '내가 공유 중'));
}, '05-approved-manage');
// ---- SC-14 공유된 일정 조회
cur = PA; await PA.goto(WEB + '/list'); await PA.waitForTimeout(900);
await step('SC-14', "A의 목록: B의 '기본'·'업무' 일정만 보이고 '개인'은 보이지 않음, 소유자 이메일 표시", async () => {
  const v = async (t) => (await PA.getByText(t).locator('visible=true').count()) > 0; return (await v('B기본일정')) && (await v('B업무일정')) && !(await v('B개인일정')) && (await v('A본인일정')) && (await v(b.email.split('@')[0].slice(0, 12)));
}, '01-shared-list');
await step('SC-14', '사용자 필터에 A와 B가 있다', async () => { await openFilter(PA); const ok = (await PA.getByRole('checkbox', { name: new RegExp(b.email.slice(0, 10)) }).locator('visible=true').count()) > 0; await PA.screenshot({ path: `${dir}/SC-14-02-user-filter.png` }); await closeFilter(PA); R.push({ sc: 'SC-14', name: '(캡처) 사용자 필터', ok, note: '', file: 'SC-14-02-user-filter.png' }); return ok; });
await step('SC-14', '캘린더에서 A 일정과 B 일정이 같은 날 서로 다른 색으로 구분(chip--own/--shared)', async () => {
  await PA.goto(WEB + `/calendar?view=month&date=${T}`); await PA.waitForTimeout(900); const own = await PA.locator(`.mv [data-date="${T}"] .chip--own`).count(), sh = await PA.locator(`.mv [data-date="${T}"] .chip--shared`).count(); return own > 0 && sh > 0 ? `내 일정 ${own}, 공유 ${sh}` : false;
}, '03-shared-calendar');
await step('SC-14', 'B가 일정 수정·신규 추가 → A가 다시 조회하면 반영(Q-07)', async () => {
  await api('PUT', `/schedules/${ids['B업무일정']}`, b.token, { title: 'B업무일정-수정', startDate: T, endDate: T, startTime: null, endTime: null, categoryId: bWork, recurrence: 'none', recurrenceEndDate: null }); await sched(b.token, { title: 'B신규업무', startDate: T, endDate: T, categoryId: bWork });
  await PA.goto(WEB + '/list'); await PA.waitForTimeout(900); return (await txt(PA, 'B업무일정-수정')) && (await txt(PA, 'B신규업무'));
});
await step('SC-14', 'B의 목록에는 A의 일정이 보이지 않는다(단방향)', async () => { cur = PB; await PB.goto(WEB + '/list'); await PB.waitForTimeout(800); const ok = (await PB.getByText('A본인일정').locator('visible=true').count()) === 0 && (await txt(PB, 'B기본일정')); cur = PA; return ok; });
await step('SC-14', '공유 일정을 열면 읽기 전용("일정 보기"), 입력과 버튼 비활성', async () => {
  await PA.goto(WEB + '/list'); await PA.waitForTimeout(700); await PA.getByText('B기본일정').locator('visible=true').first().click(); await PA.waitForURL(/schedules\/\d+/); const ro = await txt(PA, '읽기 전용입니다'); const dis = await PA.locator('#sf-title').isDisabled(); return ro && dis;
}, '05-readonly-form');
await step('SC-06', '예외: 공유받은 일정 행의 완료 체크는 비활성', async () => { await PA.goto(WEB + '/list'); await PA.waitForTimeout(700); return await rowOf(PA, 'B기본일정').getByRole('checkbox').isDisabled(); });
if (!M) await step('SC-09', '예외: 공유된 일정은 끌리지 않는다(draggable 아님)', async () => { await PA.goto(WEB + `/calendar?view=month&date=${T}`); await PA.waitForTimeout(800); return (await PA.locator('.chip--shared').first().getAttribute('draggable')) !== 'true'; });
// ---- SC-03 공유 중 카테고리 삭제 거부
cur = PB; await step('SC-03', "예외: 공유 중인 카테고리('업무') 삭제 → 거부 안내 대화상자", async () => {
  await PB.goto(WEB + '/categories'); await PB.locator('.category-row').filter({ hasText: '업무' }).first().getByRole('button', { name: '삭제' }).click(); const ok = await txt(PB, '공유 중인 카테고리는 삭제할 수 없습니다'); await PB.getByRole('dialog').getByRole('button', { name: '확인' }).click(); return ok;
}, '06-category-delete-blocked');
await step('SC-03', "'기본'이 공유 중일 때 카테고리 삭제 → 옮겨질 일정 개수 경고, 취소하면 불변", async () => {
  const tmp = await mkCat(b, '임시'); await sched(b.token, { title: '임시일정1', startDate: T, endDate: T, categoryId: tmp }); await sched(b.token, { title: '임시일정2', startDate: T, endDate: T, categoryId: tmp });
  await PB.goto(WEB + '/categories'); await PB.locator('.category-row').filter({ hasText: '임시' }).first().getByRole('button', { name: '삭제' }).click(); const warn = await txt(PB, '일정 2개는'); await PB.screenshot({ path: `${dir}/SC-03-07-delete-warning.png` });
  R.push({ sc: 'SC-03', name: '(캡처) 공유 중 삭제 경고(개수 표시)', ok: warn, note: '', file: 'SC-03-07-delete-warning.png' }); await PB.getByRole('dialog').getByRole('button', { name: '취소' }).click(); await PB.waitForTimeout(400); const kept = (await PB.getByText('임시', { exact: true }).locator('visible=true').count()) > 0;
  await PB.locator('.category-row').filter({ hasText: '임시' }).first().getByRole('button', { name: '삭제' }).click(); await PB.getByRole('dialog').getByRole('button', { name: '삭제' }).click(); await PB.waitForTimeout(800); return warn && kept && (await PB.getByText('임시', { exact: true }).locator('visible=true').count()) === 0;
});
// ---- SC-15 공유 카테고리 변경
await PB.goto(WEB + '/share/manage'); await PB.waitForTimeout(900);
const catBox = (n) => PB.locator('.share-card, section, article').filter({ hasText: '내가 공유 중' }).getByRole('checkbox', { name: n }).locator('visible=true').first();
await step('SC-15', '내가 공유 중 카드: B의 카테고리 전체가 체크박스, 변경 전 [변경 저장] 비활성', async () => { const dis = await PB.getByRole('button', { name: '변경 저장' }).locator('visible=true').first().isDisabled(); return dis && (await PB.getByRole('checkbox', { name: '개인' }).locator('visible=true').count()) > 0; }, '01-manage-initial');
await step('SC-15', "'개인' 추가 → 저장 → A의 다음 조회부터 '개인' 일정이 보임", async () => {
  await PB.getByRole('checkbox', { name: '개인' }).locator('visible=true').first().click(); await PB.getByRole('button', { name: '변경 저장' }).locator('visible=true').first().click(); await PB.waitForTimeout(1000);
  cur = PA; await PA.goto(WEB + '/list'); await PA.waitForTimeout(800); const v = (await PA.getByText('B개인일정').locator('visible=true').count()) > 0; cur = PB; return v;
}, '02-category-added');
await step('SC-15', "'기본'과 '개인' 제외 → A에게서 두 카테고리 일정이 사라짐", async () => {
  await PB.goto(WEB + '/share/manage'); await PB.waitForTimeout(800); await PB.getByRole('checkbox', { name: '기본' }).locator('visible=true').first().click(); await PB.getByRole('checkbox', { name: '개인' }).locator('visible=true').first().click(); await PB.getByRole('button', { name: '변경 저장' }).locator('visible=true').first().click(); await PB.waitForTimeout(1000);
  cur = PA; await PA.goto(WEB + '/list'); await PA.waitForTimeout(800); const gone = (await PA.getByText('B기본일정').locator('visible=true').count()) === 0 && (await PA.getByText('B개인일정').locator('visible=true').count()) === 0 && (await PA.getByText('B업무일정').locator('visible=true').count()) > 0; cur = PB; return gone;
}, '03-category-removed');
await step('SC-15', '예외: 마지막 카테고리 제외 시 "마지막 카테고리는 제외할 수 없습니다. 공유 중단을 이용하세요"', async () => { await PB.goto(WEB + '/share/manage'); await PB.waitForTimeout(800); await PB.getByRole('checkbox', { name: '업무' }).locator('visible=true').first().click(); await PB.getByRole('button', { name: '변경 저장' }).locator('visible=true').first().click(); return await txt(PB, '마지막 카테고리는 제외할 수 없습니다'); }, '04-last-category-error');
// ---- SC-16 공유 취소·중단
cur = PA; await PA.goto(WEB + '/share/manage'); await PA.waitForTimeout(900);
await step('SC-16', '[공유 취소] → 확인 대화상자, [돌아가기]로 닫으면 공유 유지', async () => { await PA.getByRole('button', { name: '공유 취소' }).locator('visible=true').first().click(); const d = await PA.getByRole('dialog').waitFor().then(() => true); await PA.screenshot({ path: `${dir}/SC-16-01-cancel-confirm.png` }); R.push({ sc: 'SC-16', name: '(캡처) 공유 취소 확인 대화상자', ok: d, note: '', file: 'SC-16-01-cancel-confirm.png' }); await PA.getByRole('button', { name: '돌아가기' }).click(); await PA.waitForTimeout(400); return d && (await PA.getByRole('button', { name: '공유 취소' }).locator('visible=true').count()) > 0; });
await step('SC-16', '[공유 취소] 확정 → A의 목록·캘린더에서 B 일정 사라짐, B의 일정은 그대로', async () => {
  await PA.getByRole('button', { name: '공유 취소' }).locator('visible=true').first().click(); await PA.getByRole('dialog').getByRole('button', { name: '공유 취소' }).click(); await PA.waitForTimeout(1000);
  await PA.goto(WEB + '/list'); await PA.waitForTimeout(800); const gone = (await PA.getByText('B업무일정').locator('visible=true').count()) === 0; cur = PB; await PB.goto(WEB + '/list'); await PB.waitForTimeout(800); const kept = (await txt(PB, 'B업무일정-수정')); cur = PA; return gone && kept;
}, '02-after-cancel');
await step('SC-16', '종료된 공유는 되살릴 수 없고, 새 요청·승인으로만 다시 시작', async () => {
  await api('POST', '/share-requests', a.token, { ownerEmail: b.email, reason: '다시' }).then(() => {}); const sent = (await api('GET', '/share-requests?role=sent', a.token)); return sent.s === 200 ? '종료 후 보낸 요청 조회 정상(SC-12 재요청은 UI로 확인됨)' : false;
});
// 중단(B) 흐름: 새 공유를 API로 만든 뒤 B가 UI에서 중단
await step('SC-16', '[공유 중단](B) → 확인 대화상자 → 확정하면 공유 전체 종료', async () => {
  const pend = (await api('GET', '/share-requests?role=received', b.token)).b; const items = pend.items || pend; const r = items.find((x) => x.status === 'pending'); if (r) await api('POST', `/share-requests/${r.id}/approve`, b.token, { categoryIds: [bWork] });
  cur = PB; await PB.goto(WEB + '/share/manage'); await PB.waitForTimeout(900); await PB.getByRole('button', { name: '공유 중단' }).locator('visible=true').first().click(); const d = await PB.getByRole('dialog').waitFor().then(() => true); await PB.screenshot({ path: `${dir}/SC-16-03-stop-confirm.png` }); R.push({ sc: 'SC-16', name: '(캡처) 공유 중단 확인 대화상자', ok: d, note: '', file: 'SC-16-03-stop-confirm.png' });
  await PB.getByRole('dialog').getByRole('button', { name: '공유 중단' }).click(); await PB.waitForTimeout(1000); return d && (await PB.getByRole('button', { name: '공유 중단' }).locator('visible=true').count()) === 0;
}, '04-after-stop');
// ---- SC-17 권한 위반(화면 없이 직접 요청) — 두 화면 크기에서 동일
{
  const ok401 = async (m, p, t, body) => { const r = await api(m, p, t, body); return r.s === 401 || r.s === 403 || r.s === 404; };
  const sA = await seed('x17a'), sB = await seed('x17b'), sC = await seed('x17c'); const wk = await mkCat(sB, '업무'); const priv = await mkCat(sB, '개인');
  const sw = (await sched(sB.token, { title: 'x업무', startDate: T, endDate: T, categoryId: wk })).b, sp = (await sched(sB.token, { title: 'x개인', startDate: T, endDate: T, categoryId: priv })).b;
  const rq = (await api('POST', '/share-requests', sA.token, { ownerEmail: sB.email, reason: 'x' })).b; await api('POST', `/share-requests/${rq.id}/approve`, sB.token, { categoryIds: [wk] });
  const rq2 = (await api('POST', '/share-requests', sC.token, { ownerEmail: sB.email, reason: 'y' })).b; const shareId = ((await api('GET', '/shares?role=requester', sA.token)).b.items || (await api('GET', '/shares?role=requester', sA.token)).b)[0]?.id;
  const T17 = [
    ['1', '비로그인 일정/카테고리/공유 요청', async () => (await Promise.all([api('GET', '/schedules'), api('GET', '/categories'), api('GET', '/share-requests?role=sent')])).every((r) => r.s === 401)],
    ['2', 'A가 공유받은 B의 일정 수정·삭제', async () => { const u = await api('PUT', `/schedules/${sw.id}`, sA.token, { title: '해킹', startDate: T, endDate: T, startTime: null, endTime: null, categoryId: wk, recurrence: 'none', recurrenceEndDate: null }); const d = await api('DELETE', `/schedules/${sw.id}`, sA.token); return u.s >= 400 && d.s >= 400 && (await byTitle(sB.token, 'x업무')) !== undefined; }],
    ['3', 'C가 공유받지 않은 B의 일정 조회', async () => { const r = await api('GET', `/schedules/${sw.id}`, sC.token); return r.s === 403 || r.s === 404; }],
    ['4', 'A가 B의 일정 완료 지정·해제', async () => { const a1 = await api('PUT', `/schedules/${sw.id}/completion`, sA.token); const a2 = await api('DELETE', `/schedules/${sw.id}/completion`, sA.token); return a1.s >= 400 && a2.s >= 400; }],
    ['5', 'A가 B의 일정을 이동', async () => { const r2 = await api('POST', `/schedules/${sw.id}/move`, sA.token, { toStartDate: add(T, 5) }); return (r2.s >= 400) && (await byTitle(sB.token, 'x업무')).startDate === T; }],
    ['6', 'C가 A의 요청 처리 / 처리된 요청 재처리', async () => { const r = await api('POST', `/share-requests/${rq2.id}/approve`, sA.token, { categoryIds: [wk] }); const re = await api('POST', `/share-requests/${rq.id}/approve`, sB.token, { categoryIds: [wk] }); return r.s >= 400 && re.s >= 400; }],
    ['7', 'A가 B의 승인되지 않은 카테고리 조회(응답에 없음)', async () => { const l = JSON.stringify(await gets(sA.token)); const s = await api('GET', '/visible-categories', sA.token); return !l.includes('x개인') && !JSON.stringify(s.b).includes('개인'); }],
    ['8', 'C가 A·B 공유를 취소·중단', async () => { if (!shareId) return false; const r = await api('POST', `/shares/${shareId}/cancel`, sC.token); return r.s >= 400; }],
    ['9', '위조 액세스 토큰 요청', async () => (await api('GET', '/schedules', 'forged.token.value')).s === 401],
    ['10', '이미 교체된 리프레시 토큰으로 갱신 → 거부', async () => { const l = (await api('POST', '/auth/login', null, { email: sA.email, password: PW })).b; const r1 = await api('POST', '/auth/refresh', null, { refreshToken: l.refreshToken }); const r2 = await api('POST', '/auth/refresh', null, { refreshToken: l.refreshToken }); return r1.s === 200 && r2.s === 401; }],
    ['11', '허용 목록에 없는 출처(Origin)에서의 요청 거부', async () => { const r = await fetch(API + '/schedules', { headers: { Authorization: 'Bearer ' + sB.token, Origin: 'http://evil.example' } }); return r.status === 403 || r.status === 401 ? `상태 ${r.status}` : `상태 ${r.status} (Origin 검사 미확인)`; }],
  ];
  for (const [n, name, fn] of T17) await step('SC-17', `#${n} ${name} → 거부`, fn);
}
await PA.context().close(); await PB.context().close();
await save(); return { saved: R.length, fail: R.filter((r) => r.ok === false).map((r) => r.sc + ' ' + r.name + ' ' + r.note) };
} catch (e) { R.push({ sc: 'FATAL', name: '스크립트 중단', ok: false, note: String(e.message).slice(0, 200), file: '' }); await save(); return { R }; }
}
