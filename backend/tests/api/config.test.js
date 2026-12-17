import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, ConfigError } from '../../src/config/index.js';

const base = { DATABASE_URL: 'postgresql://u:p@localhost/x', JWT_SECRET: 's' };

test('필수 값(DB 접속 정보, JWT 서명 키)이 없으면 시작하지 않는다', () => {
  assert.throws(() => loadConfig({ JWT_SECRET: 's' }), ConfigError);
  assert.throws(() => loadConfig({ DATABASE_URL: 'x' }), ConfigError);
});

test('NFR-06 TTL 기본값은 15m, 14d', () => {
  const c = loadConfig(base);
  assert.equal(c.accessTtlSeconds, 900);
  assert.equal(c.refreshTtlSeconds, 14 * 86400);
});

test('NFR-06 TTL 형식 오류나 0 이하이면 시작하지 않는다', () => {
  for (const v of ['abc', '0m', '-5m', '15', '1.5h']) {
    assert.throws(() => loadConfig({ ...base, JWT_ACCESS_TTL: v }), ConfigError, v);
    assert.throws(() => loadConfig({ ...base, JWT_REFRESH_TTL: v }), ConfigError, v);
  }
});

test('P-02 APP_TIMEZONE 기본값 Asia/Seoul, 잘못된 이름은 거부', () => {
  assert.equal(loadConfig(base).timezone, 'Asia/Seoul');
  assert.throws(() => loadConfig({ ...base, APP_TIMEZONE: 'Mars/Base' }), ConfigError);
});

test('PORT 기본값 3000, 잘못된 값은 거부', () => {
  assert.equal(loadConfig(base).port, 3000);
  assert.throws(() => loadConfig({ ...base, PORT: 'abc' }), ConfigError);
});

test('CORS 기본값: development는 5173, test는 빈 목록, 와일드카드 거부', () => {
  assert.deepEqual(loadConfig(base).corsAllowedOrigins, ['http://localhost:5173']);
  assert.deepEqual(loadConfig({ NODE_ENV: 'test', TEST_DATABASE_URL: 'x', JWT_SECRET: 's' }).corsAllowedOrigins, []);
  assert.throws(() => loadConfig({ ...base, CORS_ALLOWED_ORIGINS: '*' }), ConfigError);
});

test('test 환경은 TEST_DATABASE_URL을 쓴다', () => {
  assert.throws(() => loadConfig({ ...base, NODE_ENV: 'test' }), ConfigError);
});

test('보안 점검 #7 운영에서는 JWT_SECRET이 32자 미만이면 시작하지 않는다', () => {
  assert.throws(() => loadConfig({ ...base, NODE_ENV: 'production', CORS_ALLOWED_ORIGINS: 'https://app.example.com' }), ConfigError);
  assert.doesNotThrow(() => loadConfig({ ...base, JWT_SECRET: 'x'.repeat(32), NODE_ENV: 'production', CORS_ALLOWED_ORIGINS: 'https://app.example.com' }));
  assert.doesNotThrow(() => loadConfig(base)); // 개발·테스트는 제한하지 않는다
});
