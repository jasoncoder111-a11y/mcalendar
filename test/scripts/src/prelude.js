const VP = '__VP__', M = VP === 'mobile';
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
const save = async () => { try { await fetch(`http://127.0.0.1:3999/save?vp=${VP}&part=__PART__`, { method: 'POST', body: JSON.stringify(R) }); } catch (e) {} };
const rowOf = (p, title) => p.getByText(title, { exact: false }).locator('visible=true').first().locator('xpath=ancestor::*[self::tr or self::li][1]');
const openFilter = async (p) => { if (M) { await p.getByRole('button', { name: '필터' }).click(); await p.getByRole('dialog').waitFor(); } };
const closeFilter = async (p) => { if (M) { await p.getByRole('dialog').getByRole('button', { name: '닫기' }).click(); await p.waitForTimeout(300); } };
const gets = async (t) => { const r = await api('GET', '/schedules', t); return r.b.items || r.b; };
const byTitle = async (t, title) => (await gets(t)).find((s) => s.title === title);
const newUserPage = async (tag) => { const U = await seed(tag); const p = await mk(); await loginUI(p, U.email); return { U, p }; };
const waitOff = async (p, re) => p.waitForURL((u) => !re.test(u.pathname), { timeout: 6000 });
