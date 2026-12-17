import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp } from '../helpers/test-app.js';

const ALLOWED = 'http://localhost:5173';
let app;
before(async () => { app = await startTestApp({ CORS_ALLOWED_ORIGINS: ALLOWED }); });
after(() => app.close());

test('NFR-07-1 목록에 없는 Origin은 403이고 CORS 허용 헤더가 없다', async () => {
  const res = await app.request('GET', '/api/health', { headers: { Origin: 'http://evil.example' } });
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, 'ORIGIN_NOT_ALLOWED');
  assert.equal(res.headers.get('access-control-allow-origin'), null);
});

test('NFR-07-1 목록에 있는 Origin은 허용 헤더가 붙고 preflight가 성공한다', async () => {
  const res = await app.request('GET', '/api/health', { headers: { Origin: ALLOWED } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), ALLOWED);
  const pre = await app.request('OPTIONS', '/api/v1/auth/login', {
    headers: { Origin: ALLOWED, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' },
  });
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('access-control-allow-headers'), /Authorization/);
  assert.match(pre.headers.get('access-control-allow-methods'), /POST/);
});

test('NFR-07-1 목록에 없는 Origin의 preflight도 거부한다', async () => {
  const pre = await app.request('OPTIONS', '/api/v1/auth/refresh', {
    headers: { Origin: 'http://evil.example', 'Access-Control-Request-Method': 'POST' },
  });
  assert.equal(pre.status, 403);
  assert.equal(pre.headers.get('access-control-allow-origin'), null);
});

test('NFR-07-2 Origin이 없는 요청은 막히지 않고 자격 증명·쿠키 헤더가 없다', async () => {
  const res = await app.request('GET', '/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-credentials'), null);
  assert.equal(res.headers.get('set-cookie'), null);
  const allowedRes = await app.request('GET', '/api/health', { headers: { Origin: ALLOWED } });
  assert.equal(allowedRes.headers.get('access-control-allow-credentials'), null);
});

test('PR-28 허용 출처 목록이 비어 있으면 교차 출처 요청을 모두 거부한다', async () => {
  const empty = await startTestApp({ CORS_ALLOWED_ORIGINS: '' });
  try {
    assert.equal((await empty.request('GET', '/api/health', { headers: { Origin: ALLOWED } })).status, 403);
    assert.equal((await empty.request('GET', '/api/health')).status, 200);
  } finally { await empty.close(); }
});
