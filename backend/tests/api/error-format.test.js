import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createApp } from '../../src/app.js';
import { createErrorHandler } from '../../src/middleware/error-handler.js';
import { startTestApp } from '../helpers/test-app.js';
import { badRequest } from '../../src/common/errors.js';

const lines = [];
const logger = { info: (m, f) => lines.push({ m, ...f }), warn: (m, f) => lines.push({ m, ...f }), error: (m, f) => lines.push({ m, ...f }) };

async function withServer(app, fn) {
  const server = app.listen(0);
  try { await fn(`http://127.0.0.1:${server.address().port}`); } finally { server.close(); }
}

test('PR-32 500 응답에 스택·SQL·내부 메시지가 없고 오류는 한 형식', async () => {
  const app = express();
  app.get('/boom', () => { throw new Error('SELECT * FROM users secret'); });
  app.get('/bad', (req, res, next) => next(badRequest('X_BAD', '잘못됨')));
  app.use(createErrorHandler(logger));
  await withServer(app, async (url) => {
    const r500 = await fetch(`${url}/boom`);
    const body = await r500.json();
    assert.equal(r500.status, 500);
    assert.deepEqual(Object.keys(body.error).sort(), ['code', 'message']);
    assert.ok(!JSON.stringify(body).includes('SELECT'));
    const r400 = await fetch(`${url}/bad`);
    assert.deepEqual(await r400.json(), { error: { code: 'X_BAD', message: '잘못됨' } });
  });
});

test('헬스 체크는 토큰 없이 200이고 DB 상태를 포함, 404는 warn 로그', async () => {
  lines.length = 0;
  const client = { query: async () => ({ rows: [{ ok: 1 }] }), release() {} };
  const pool = { connect: async () => client, totalCount: 1, idleCount: 1, waitingCount: 0 };
  await withServer(createApp({ pool, logger, config: { corsAllowedOrigins: [] }, clock: { today: () => '2026-12-16' } }), async (url) => {
    const res = await fetch(`${url}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.checks.database.status, 'up');
    const nf = await fetch(`${url}/api/nothing`, { method: 'POST', body: 'secret-body' });
    assert.equal(nf.status, 404);
    await new Promise((r) => setTimeout(r, 20));
  });
  const warn = lines.find((l) => l.status === 404);
  assert.ok(warn.requestId && warn.method && warn.path && 'durationMs' in warn && 'userId' in warn);
  assert.ok(!JSON.stringify(lines).includes('secret-body'));
});

test('보안 점검 #14 지원하지 않는 charset의 본문은 500이 아니라 400이다', async () => {
  const app = await startTestApp();
  try {
    const r = await fetch(`${app.url}/api/v1/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-7' }, body: '{}' });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, 'REQUEST_VALIDATION_FAILED');
  } finally { await app.close(); }
});
