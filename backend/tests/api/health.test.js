import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startTestApp } from '../helpers/test-app.js';
import { loadConfig, ConfigError } from '../../src/config/index.js';
import { createHttpCheck, runCheck } from '../../src/modules/health/health.checks.js';

let upstream; let upstreamStatus = 200; let upstreamDelayMs = 0; let upstreamUrl;
before(async () => {
  upstream = http.createServer((req, res) => setTimeout(() => { res.statusCode = upstreamStatus; res.end('x'); }, upstreamDelayMs)).listen(0);
  upstreamUrl = `http://127.0.0.1:${upstream.address().port}/health`;
});
after(() => upstream.close());

test('PR-35 헬스 체크는 토큰 없이 200이고 데이터베이스 상태·지연 시간을 담는다', async () => {
  const app = await startTestApp();
  try {
    const res = await app.request('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.checks.database.status, 'up');
    assert.equal(typeof res.body.checks.database.latencyMs, 'number');
    // API 서버와 DB 서버 사이의 통신 지연: 연결 확보 시간과 쿼리 왕복 시간, 풀 상태
    const db = res.body.checks.database;
    for (const key of ['acquireMs', 'queryMs']) assert.ok(typeof db[key] === 'number' && db[key] >= 0, key);
    assert.ok(db.queryMs <= db.latencyMs);
    assert.deepEqual(Object.keys(db.pool).sort(), ['idle', 'total', 'waiting']);
    assert.ok(db.pool.total >= 1 && db.pool.waiting === 0);
    assert.ok(res.body.timestamp && res.body.uptimeSeconds >= 0);
    assert.deepEqual(Object.keys(res.body.checks), ['database']); // 외부 API를 설정하지 않으면 DB만
  } finally { await app.close(); }
});

test('PR-35 외부 API가 정상이면 checks에 함께 나온다. 4xx는 서버가 살아 있는 것으로 본다', async () => {
  const app = await startTestApp({ EXTERNAL_HEALTH_CHECKS: `partner=${upstreamUrl}` });
  try {
    upstreamStatus = 200;
    const ok = await app.request('GET', '/api/health');
    assert.equal(ok.status, 200);
    assert.equal(ok.body.checks.partner.status, 'up');
    upstreamStatus = 404;
    assert.equal((await app.request('GET', '/api/health')).status, 200);
  } finally { upstreamStatus = 200; await app.close(); }
});

test('PR-35 외부 API가 5xx이거나 연결할 수 없으면 503, 응답에 URL·오류 내용이 없다', async () => {
  const app = await startTestApp({ EXTERNAL_HEALTH_CHECKS: `partner=${upstreamUrl}, dead=http://127.0.0.1:1/x` });
  try {
    upstreamStatus = 503;
    const res = await app.request('GET', '/api/health');
    assert.equal(res.status, 503);
    assert.equal(res.body.status, 'degraded');
    assert.deepEqual([res.body.checks.database.status, res.body.checks.partner.status, res.body.checks.dead.status], ['up', 'down', 'down']);
    assert.ok(!res.text.includes('127.0.0.1') && !res.text.includes('ECONNREFUSED'));
    assert.ok(app.logger.lines.some((l) => l.message === 'health.check.failed' && l.dependency === 'dead'));
  } finally { upstreamStatus = 200; await app.close(); }
});

test('PR-35 데이터베이스에 연결할 수 없으면 503이다', async () => {
  const app = await startTestApp();
  try {
    await app.pool.end(); // 풀을 닫아 DB 장애를 흉내낸다
    const res = await app.request('GET', '/api/health');
    assert.equal(res.status, 503);
    assert.equal(res.body.checks.database.status, 'down');
    assert.equal(res.body.checks.database.queryMs, undefined); // 실패하면 지연 값이 없다
  } finally { await app.close().catch(() => {}); }
});

test('PR-35 응답이 늦으면 시간 제한 안에 down으로 처리한다', async () => {
  upstreamDelayMs = 400;
  try {
    const result = await runCheck(createHttpCheck({ name: 'slow', url: upstreamUrl }), { timeoutMs: 100 });
    assert.equal(result.status, 'down');
    assert.ok(result.latencyMs < 350);
  } finally { upstreamDelayMs = 0; }
});

test('PR-28 EXTERNAL_HEALTH_CHECKS 형식 검증', () => {
  const base = { DATABASE_URL: 'x', JWT_SECRET: 's' };
  assert.deepEqual(loadConfig(base).externalHealthChecks, []);
  assert.deepEqual(loadConfig({ ...base, EXTERNAL_HEALTH_CHECKS: ' ' }).externalHealthChecks, []);
  assert.deepEqual(loadConfig({ ...base, EXTERNAL_HEALTH_CHECKS: 'a=https://x.test/h, b=http://y.test' }).externalHealthChecks,
    [{ name: 'a', url: 'https://x.test/h' }, { name: 'b', url: 'http://y.test' }]);
  for (const bad of ['nourl', 'a=ftp://x.test', 'a=notaurl', '=https://x.test', 'database=https://x.test', 'bad name=https://x.test']) {
    assert.throws(() => loadConfig({ ...base, EXTERNAL_HEALTH_CHECKS: bad }), ConfigError, bad);
  }
});
