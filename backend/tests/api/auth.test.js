import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { startTestApp, TEST_JWT_SECRET } from '../helpers/test-app.js';

let app;
before(async () => { app = await startTestApp({ JWT_ACCESS_TTL: '2s' }); });
after(() => app.close());
beforeEach(async () => {
  await app.pool.query('TRUNCATE users RESTART IDENTITY CASCADE');
  app.logger.lines.length = 0;
});

const PW = 's3cret-pass';
const signUp = (email = 'a@x.com', password = PW) => app.request('POST', '/api/v1/auth/signup', { body: { email, password } });
const logIn = (email = 'a@x.com', password = PW) => app.request('POST', '/api/v1/auth/login', { body: { email, password } });
const refresh = (refreshToken) => app.request('POST', '/api/v1/auth/refresh', { body: { refreshToken } });
const logOut = (refreshToken) => app.request('POST', '/api/v1/auth/logout', { body: { refreshToken } });
const probe = (token) => app.request('GET', '/api/v1/categories', { token });
const counts = async () => (await app.pool.query(
  'SELECT (SELECT count(*) FROM users)::int u, (SELECT count(*) FROM categories)::int c, (SELECT count(*) FROM sessions)::int s',
)).rows[0];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- BE-05 ----
test('FR-01-1 새 이메일로 가입하고 로그인할 수 있다', async () => {
  const s = await signUp();
  assert.equal(s.status, 201);
  assert.deepEqual(s.body, { id: 1, email: 'a@x.com' });
  const l = await logIn();
  assert.equal(l.status, 200);
  assert.deepEqual(Object.keys(l.body).sort(), ['accessToken', 'refreshToken', 'user']);
  assert.deepEqual(l.body.user, { id: 1, email: 'a@x.com' });
});

test('FR-01-4 가입 직후 \'기본\' 카테고리가 있다(is_default=true)', async () => {
  await signUp();
  const { rows } = await app.pool.query('SELECT name, is_default FROM categories');
  assert.deepEqual(rows, [{ name: '기본', is_default: true }]);
});

test('FR-01-2 이미 가입된 이메일 가입은 409이고 DB가 그대로다. 대소문자·공백만 다른 이메일도 같다', async () => {
  await signUp();
  const before = await counts();
  for (const email of ['a@x.com', ' A@X.com ']) {
    const r = await signUp(email);
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'AUTH_EMAIL_DUPLICATE');
  }
  assert.deepEqual(await counts(), before);
});

test('FR-01-2 이메일은 정규화되어 저장되고 대소문자 다른 입력으로도 로그인된다', async () => {
  await signUp('  Mixed@Case.COM ');
  const { rows } = await app.pool.query('SELECT email FROM users');
  assert.equal(rows[0].email, 'mixed@case.com');
  assert.equal((await logIn('MIXED@case.com')).status, 200);
});

test('FR-01-2 잘못된 비밀번호와 없는 이메일 로그인은 같은 응답이고 세션이 생기지 않는다', async () => {
  await signUp();
  const wrongPw = await logIn('a@x.com', 'wrong-password');
  const noUser = await logIn('nobody@x.com');
  assert.equal(wrongPw.status, 401);
  assert.equal(noUser.status, 401);
  assert.deepEqual(wrongPw.body, noUser.body);
  assert.equal(wrongPw.body.error.code, 'AUTH_INVALID_CREDENTIALS');
  assert.equal((await counts()).s, 0);
});

test('FR-01-2 형식이 잘못된 가입·로그인은 400이다', async () => {
  const cases = [{}, { email: 'x' }, { email: 'a@x.com' }, { email: 'a@x.com', password: 'short' },
    { email: 'a@x.com', password: 'a'.repeat(73) }, { email: 1, password: PW }, { email: 'a'.repeat(250) + '@x.com', password: PW }];
  for (const body of cases) {
    for (const path of ['signup', 'login']) {
      const r = await app.request('POST', `/api/v1/auth/${path}`, { body });
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.equal(r.body.error.code, 'REQUEST_VALIDATION_FAILED');
    }
  }
  const arr = await app.request('POST', '/api/v1/auth/signup', { body: [1] });
  assert.equal(arr.status, 400);
  const bad = await fetch(`${app.url}/api/v1/auth/signup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(bad.status, 400);
  assert.equal((await counts()).u, 0);
});

test('PR-13 \'기본\' 생성 중 오류가 나면 users 행도 남지 않는다', async () => {
  await app.pool.query(`CREATE FUNCTION fail_cat() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'boom'; END $$`);
  await app.pool.query('CREATE TRIGGER trg_fail BEFORE INSERT ON categories FOR EACH ROW EXECUTE FUNCTION fail_cat()');
  try {
    const r = await signUp();
    assert.equal(r.status, 500);
    assert.equal(r.body.error.code, 'COMMON_INTERNAL_ERROR');
    assert.ok(!r.text.includes('boom'));
    assert.equal((await counts()).u, 0);
  } finally {
    await app.pool.query('DROP TRIGGER trg_fail ON categories');
    await app.pool.query('DROP FUNCTION fail_cat()');
  }
});

test('NFR-04-1 password_hash는 원문과 다르고 응답과 로그에 비밀번호·해시가 없다', async () => {
  const s = await signUp();
  const l = await logIn();
  await logIn('a@x.com', 'wrong-password');
  const { rows } = await app.pool.query('SELECT password_hash FROM users');
  const hash = rows[0].password_hash;
  assert.notEqual(hash, PW);
  assert.match(hash, /^\$2[aby]\$/);
  for (const text of [s.text, l.text, JSON.stringify(app.logger.lines)]) {
    assert.ok(!text.includes(PW) && !text.includes('wrong-password'));
    assert.ok(!text.includes(hash));
  }
  assert.ok(!JSON.stringify(app.logger.lines).includes('a@x.com'), '이메일은 마스킹되어야 한다');
});

// ---- BE-06 ----
test('FR-01-6 로그인하면 두 토큰이 오고 액세스 토큰 수명이 환경 변수를 따르며 만료 뒤 갱신으로 계속 쓴다', async () => {
  await signUp();
  const { body } = await logIn();
  const claims = jwt.decode(body.accessToken);
  assert.equal(claims.exp - claims.iat, 2); // JWT_ACCESS_TTL=2s
  assert.equal((await probe(body.accessToken)).status, 200); // 인증 통과
  await sleep(2200);
  assert.equal((await probe(body.accessToken)).status, 401);
  const r = await refresh(body.refreshToken);
  assert.equal(r.status, 200);
  assert.notEqual(r.body.refreshToken, body.refreshToken);
  assert.equal((await probe(r.body.accessToken)).status, 200);
});

test('NFR-06-1 DB에 토큰 원문이 없고 응답에 Set-Cookie가 없으며 JWT에 개인정보가 없다', async () => {
  await signUp();
  const l = await logIn();
  const r = await refresh(l.body.refreshToken);
  for (const res of [l, r]) assert.equal(res.headers.get('set-cookie'), null);
  const { rows } = await app.pool.query('SELECT token_hash FROM refresh_tokens');
  assert.equal(rows.length, 2);
  for (const row of rows) {
    assert.equal(row.token_hash.length, 32);
    assert.ok(!row.token_hash.toString('utf8').includes(l.body.refreshToken));
  }
  const claims = jwt.decode(l.body.accessToken);
  assert.deepEqual(Object.keys(claims).sort(), ['exp', 'iat', 'sid', 'sub']);
  assert.ok(!app.logger.lines.some((x) => JSON.stringify(x).includes(l.body.refreshToken) || JSON.stringify(x).includes(l.body.accessToken)));
});

test('FR-01-8 한 기기를 로그아웃해도 다른 기기 세션은 유효하다', async () => {
  await signUp();
  const d1 = (await logIn()).body;
  const d2 = (await logIn()).body;
  assert.equal((await logOut(d1.refreshToken)).status, 204);
  assert.equal((await probe(d2.accessToken)).status, 200);
  assert.equal((await refresh(d2.refreshToken)).status, 200);
  assert.equal((await refresh(d1.refreshToken)).status, 401);
});

test('FR-01-5 로그아웃 직후 같은 액세스 토큰은 만료 전이어도 401이다', async () => {
  await signUp();
  const t = (await logIn()).body;
  assert.equal((await probe(t.accessToken)).status, 200);
  assert.equal((await logOut(t.refreshToken)).status, 204);
  const r = await probe(t.accessToken);
  assert.equal(r.status, 401);
  assert.equal(r.body.error.code, 'AUTH_UNAUTHENTICATED');
});

test('FR-01-11 이미 폐기된 세션·모르는 토큰의 로그아웃도 204이고 본문이 없으면 400이다', async () => {
  await signUp();
  const t = (await logIn()).body;
  assert.equal((await logOut(t.refreshToken)).status, 204);
  assert.equal((await logOut(t.refreshToken)).status, 204);
  assert.equal((await logOut('unknown-token')).status, 204);
  assert.equal((await app.request('POST', '/api/v1/auth/logout', { body: {} })).status, 400);
  assert.equal((await app.request('POST', '/api/v1/auth/refresh', { body: { refreshToken: 5 } })).status, 400);
});

test('FR-01-9 이미 교체된 리프레시 토큰의 재사용은 거부되고 세션이 폐기된다', async () => {
  await signUp();
  const t0 = (await logIn()).body;
  const t1 = (await refresh(t0.refreshToken)).body;
  const reuse = await refresh(t0.refreshToken);
  assert.equal(reuse.status, 401);
  assert.equal(reuse.body.error.code, 'AUTH_REFRESH_TOKEN_INVALID');
  assert.equal((await refresh(t1.refreshToken)).status, 401); // 새 토큰도 실패
  assert.equal((await probe(t1.accessToken)).status, 401); // 액세스 토큰도 폐기
  assert.ok(app.logger.lines.some((l) => l.message === 'auth.refresh.reuse_detected' && l.level === 'warn'));
});

test('FR-01-9 동시에 같은 토큰으로 갱신하면 하나만 성공한다', async () => {
  await signUp();
  const t = (await logIn()).body;
  const results = await Promise.all(Array.from({ length: 5 }, () => refresh(t.refreshToken)));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  assert.equal(results.filter((r) => r.status === 401).length, 4);
});

test('FR-01-7 모르는 리프레시 토큰과 만료된 리프레시 토큰은 갱신에 실패한다', async () => {
  await signUp();
  assert.equal((await refresh('never-issued')).status, 401);
  const t = (await logIn()).body;
  await app.pool.query("UPDATE refresh_tokens SET expires_at = now() - interval '1 second'");
  assert.equal((await refresh(t.refreshToken)).status, 401);
});

test('NFR-06 리프레시 토큰 수명이 환경 변수를 따른다', async () => {
  await signUp();
  await logIn();
  const { rows } = await app.pool.query("SELECT extract(epoch FROM expires_at - created_at)::int AS secs FROM refresh_tokens");
  assert.ok(Math.abs(rows[0].secs - 14 * 86400) <= 2);
});

// ---- BE-07 ----
test('FR-01-3 토큰 없이 카테고리·일정·공유 경로를 요청하면 401이다', async () => {
  for (const path of ['/api/v1/categories', '/api/v1/schedules', '/api/v1/shares', '/api/v1/share-requests']) {
    for (const method of ['GET', 'POST', 'DELETE']) {
      const r = await app.request(method, path, method === 'POST' ? { body: {} } : {});
      assert.equal(r.status, 401, `${method} ${path}`);
      assert.equal(r.body.error.code, 'AUTH_UNAUTHENTICATED');
    }
  }
  assert.ok(app.logger.lines.some((l) => l.status === 401 && l.level === 'warn'));
});

test('FR-01-7 만료·위조·alg none·폐기·잘못된 형식의 토큰은 모두 401이다', async () => {
  await signUp();
  const t = (await logIn()).body;
  const claims = jwt.decode(t.accessToken);
  const forged = jwt.sign({ sid: claims.sid }, 'other-secret-other-secret-other', { algorithm: 'HS256', subject: claims.sub, expiresIn: 60 });
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: claims.sub, sid: claims.sid, exp: claims.exp + 3600 })}.`;
  const hs512 = jwt.sign({ sid: claims.sid }, TEST_JWT_SECRET, { algorithm: 'HS512', subject: claims.sub, expiresIn: 60 });
  const unknownSession = jwt.sign({ sid: '00000000-0000-0000-0000-000000000000' }, TEST_JWT_SECRET, { algorithm: 'HS256', subject: claims.sub, expiresIn: 60 });
  const otherUser = jwt.sign({ sid: claims.sid }, TEST_JWT_SECRET, { algorithm: 'HS256', subject: '999', expiresIn: 60 });
  const badSub = jwt.sign({ sid: claims.sid }, TEST_JWT_SECRET, { algorithm: 'HS256', subject: 'abc', expiresIn: 60 });
  for (const token of [forged, none, hs512, unknownSession, otherUser, badSub, 'garbage']) {
    assert.equal((await probe(token)).status, 401, token.slice(0, 20));
  }
  const noScheme = await app.request('GET', '/api/v1/categories', { headers: { Authorization: t.accessToken } });
  assert.equal(noScheme.status, 401);
  await sleep(2200);
  assert.equal((await probe(t.accessToken)).status, 401); // 만료
});

test('FR-01-5 로그아웃한 사용자가 다시 로그인하면 새 세션으로 접근할 수 있다', async () => {
  await signUp();
  const old = (await logIn()).body;
  await logOut(old.refreshToken);
  const fresh = (await logIn()).body;
  assert.equal((await probe(fresh.accessToken)).status, 200);
  assert.equal((await probe(old.accessToken)).status, 401);
});

test('PR-33 인증 요청 로그에 사용자 id가 있고 토큰은 없다', async () => {
  await signUp();
  const t = (await logIn()).body;
  await probe(t.accessToken);
  await sleep(30);
  const line = app.logger.lines.find((l) => l.message === 'request' && l.path === '/api/v1/categories');
  assert.equal(line.userId, 1);
  assert.ok(!JSON.stringify(app.logger.lines).includes(t.accessToken));
});

test('보안 점검 #10 토큰이 담긴 인증 응답은 저장하지 않고 nosniff 헤더가 붙는다', async () => {
  const res = await fetch(`${app.url}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
});
