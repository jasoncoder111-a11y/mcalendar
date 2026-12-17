// API 통합 테스트용 앱 기동·HTTP 호출 헬퍼 (PR-23, PR-26, PR-28, PR-34)
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../../src/config/index.js';
import { createPool } from '../../src/db/pool.js';
import { createApp } from '../../src/app.js';
import { createClock } from '../../src/common/clock.js';

for (const path of ['../../.env', '../../../.env']) {
  try { process.loadEnvFile(new URL(path, import.meta.url)); } catch { /* 없으면 건너뛴다 */ }
}

export const FIXED_NOW = new Date('2026-12-16T03:00:00Z'); // 한국 시간 2026-12-16 12:00
export const TEST_JWT_SECRET = 'test-only-secret-test-only-secret-0123456789';
const RESET_SCRIPT = fileURLToPath(new URL('../../scripts/reset-test-db.sh', import.meta.url));

function assertTestDatabase() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL이 없습니다');
  if (url === process.env.DATABASE_URL) throw new Error('거부: 테스트 DB가 개발 DB와 같습니다');
  if (!/_test(\?.*)?$/.test(url)) throw new Error('거부: 테스트 DB 이름은 _test로 끝나야 합니다');
  return url;
}

// 테스트 DB 초기화(DB-03 스크립트). 스크립트도 _test로 끝나지 않는 DB를 거부한다
export function resetTestDatabase() {
  const url = assertTestDatabase();
  const pgBin = 'C:/Program Files/PostgreSQL/17/bin';
  const env = { ...process.env, PATH: existsSync(pgBin) ? `${pgBin};${process.env.PATH}` : process.env.PATH };
  const result = spawnSync('bash', [RESET_SCRIPT, url], { env, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`테스트 DB 초기화 실패: ${result.stderr || result.error}`);
}

export function createCapturingLogger() {
  const lines = [];
  const push = (level) => (message, fields = {}) => lines.push({ level, message, ...fields });
  return { lines, info: push('info'), warn: push('warn'), error: push('error') };
}

export async function startTestApp(overrides = {}) {
  resetTestDatabase();
  const config = loadConfig({
    NODE_ENV: 'test',
    TEST_DATABASE_URL: process.env.TEST_DATABASE_URL,
    JWT_SECRET: TEST_JWT_SECRET,
    APP_TIMEZONE: 'Asia/Seoul',
    ...overrides,
  });
  const pool = createPool(config);
  const logger = createCapturingLogger();
  const clock = createClock(config.timezone, () => FIXED_NOW);
  const server = createApp({ pool, logger, config, clock }).listen(0);
  const url = `http://127.0.0.1:${server.address().port}`;

  async function request(method, path, { body, token, headers = {} } = {}) {
    const res = await fetch(`${url}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, headers: res.headers, text, body: text ? safeJson(text) : null };
  }

  return {
    url, config, pool, logger, clock, request,
    async close() { server.close(); await pool.end(); },
  };
}

const safeJson = (text) => { try { return JSON.parse(text); } catch { return null; } };
