import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestApp, resetTestDatabase, FIXED_NOW } from '../helpers/test-app.js';

let app;
before(async () => { app = await startTestApp(); });
after(() => app.close());

test('BE-04 샘플: 헬스 체크가 test DB에 연결되고 매번 빈 DB에서 시작한다', async () => {
  const res = await app.request('GET', '/api/health');
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.checks.database.status, 'up');
  const { rows } = await app.pool.query('SELECT count(*)::int AS n FROM users');
  assert.equal(rows[0].n, 0);
  const { rows: db } = await app.pool.query('SELECT current_database() AS name');
  assert.match(db[0].name, /_test$/);
});

test('BE-04 개발 DB를 가리키면 초기화를 거부한다', () => {
  const saved = process.env.TEST_DATABASE_URL;
  try {
    process.env.TEST_DATABASE_URL = process.env.DATABASE_URL;
    assert.throws(() => resetTestDatabase(), /거부/);
    process.env.TEST_DATABASE_URL = saved.replace(/_test(\?.*)?$/, '_dev$1');
    assert.throws(() => resetTestDatabase(), /거부/);
  } finally { process.env.TEST_DATABASE_URL = saved; }
});

test('PR-26 고정 시계는 2026-12-16이고 실행 날짜와 무관하다', () => {
  assert.equal(app.clock.today(), '2026-12-16');
  assert.equal(FIXED_NOW.toISOString(), '2026-12-16T03:00:00.000Z');
});
