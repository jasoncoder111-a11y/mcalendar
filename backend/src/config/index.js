// 환경 변수를 읽고 검증하는 유일한 위치 (PR-28, NFR-06, P-02)
const DEFAULT_ACCESS_TTL = '15m';
const DEFAULT_REFRESH_TTL = '14d';
const DEFAULT_TIMEZONE = 'Asia/Seoul';
const DEFAULT_PORT = 3000;
const DEV_CORS_ORIGINS = ['http://localhost:5173'];
const ENVIRONMENTS = ['development', 'test', 'production'];
const UNIT_SECONDS = { s: 1, m: 60, h: 3600, d: 86400 };

export class ConfigError extends Error {}

export const MIN_PRODUCTION_SECRET_LENGTH = 32; // 보안 점검 #7: 운영에서 HS256 키를 무차별 대입하기 어렵게 한다 (제안)

function requireSecret(env, key, { minLength = 1 } = {}) {
  const value = env[key];
  if (value === undefined || value.trim() === '') {
    throw new ConfigError(`필수 환경 변수가 없습니다: ${key}`);
  }
  if (value.length < minLength) {
    throw new ConfigError(`${key}는 ${minLength}자 이상이어야 합니다`);
  }
  return value;
}

// '15m', '14d' 형식을 초로 바꾼다. 형식 오류나 0 이하이면 오류 (NFR-06)
function parseTtlSeconds(env, key, defaultValue) {
  const raw = env[key] === undefined || env[key] === '' ? defaultValue : env[key];
  const match = /^(\d+)([smhd])$/.exec(raw);
  const seconds = match ? Number(match[1]) * UNIT_SECONDS[match[2]] : 0;
  if (!match || seconds <= 0) {
    throw new ConfigError(`${key} 형식이 잘못되었습니다(예: 15m, 14d): ${raw}`);
  }
  return seconds;
}

function parsePort(env) {
  const raw = env.PORT === undefined || env.PORT === '' ? String(DEFAULT_PORT) : env.PORT;
  const port = Number(raw);
  if (!/^\d+$/.test(raw) || port < 1 || port > 65535) {
    throw new ConfigError(`PORT 형식이 잘못되었습니다: ${raw}`);
  }
  return port;
}

function parseTimezone(env) {
  const tz = env.APP_TIMEZONE === undefined || env.APP_TIMEZONE === '' ? DEFAULT_TIMEZONE : env.APP_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    throw new ConfigError(`허용되지 않는 APP_TIMEZONE 입니다: ${tz}`);
  }
  return tz;
}

function parseOrigins(env, nodeEnv) {
  const raw = env.CORS_ALLOWED_ORIGINS;
  if (raw === undefined) return nodeEnv === 'development' ? DEV_CORS_ORIGINS : [];
  const origins = raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (origins.includes('*')) throw new ConfigError('CORS_ALLOWED_ORIGINS에 와일드카드(*)를 쓸 수 없습니다');
  return origins;
}

// 'name=https://host/path' 쉼표 목록. 외부 API 헬스 체크 대상이며 없으면 빈 목록
function parseExternalHealthChecks(env) {
  const raw = env.EXTERNAL_HEALTH_CHECKS;
  if (raw === undefined || raw.trim() === '') return [];
  return raw.split(',').map((item) => {
    const index = item.indexOf('=');
    const name = item.slice(0, index).trim();
    const url = item.slice(index + 1).trim();
    let valid = index > 0 && /^[a-z][a-z0-9_-]*$/i.test(name) && name.toLowerCase() !== 'database';
    try { valid &&= ['http:', 'https:'].includes(new URL(url).protocol); } catch { valid = false; }
    if (!valid) throw new ConfigError('EXTERNAL_HEALTH_CHECKS 형식이 잘못되었습니다(예: name=https://host/path, 이름 database 불가)');
    return { name, url };
  });
}

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV === undefined || env.NODE_ENV === '' ? 'development' : env.NODE_ENV;
  if (!ENVIRONMENTS.includes(nodeEnv)) {
    throw new ConfigError(`NODE_ENV는 ${ENVIRONMENTS.join(', ')} 중 하나여야 합니다: ${nodeEnv}`);
  }
  // test 환경은 TEST_DATABASE_URL을 쓴다 (PR-28)
  const databaseUrl = requireSecret(env, nodeEnv === 'test' ? 'TEST_DATABASE_URL' : 'DATABASE_URL');
  return Object.freeze({
    nodeEnv,
    port: parsePort(env),
    databaseUrl,
    jwtSecret: requireSecret(env, 'JWT_SECRET', { minLength: nodeEnv === 'production' ? MIN_PRODUCTION_SECRET_LENGTH : 1 }),
    accessTtlSeconds: parseTtlSeconds(env, 'JWT_ACCESS_TTL', DEFAULT_ACCESS_TTL),
    refreshTtlSeconds: parseTtlSeconds(env, 'JWT_REFRESH_TTL', DEFAULT_REFRESH_TTL),
    timezone: parseTimezone(env),
    corsAllowedOrigins: Object.freeze(parseOrigins(env, nodeEnv)),
    externalHealthChecks: Object.freeze(parseExternalHealthChecks(env)),
  });
}
