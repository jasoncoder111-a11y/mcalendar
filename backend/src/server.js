// 설정 검증 후 시작 (PR-28)
import { loadConfig } from './config/index.js';
import { logger } from './common/logger.js';
import { createPool, checkConnection } from './db/pool.js';
import { createClock } from './common/clock.js';
import { createApp } from './app.js';

// backend/.env, 저장소 루트 .env 순으로 읽는다(이미 있는 환경 변수는 덮어쓰지 않는다)
for (const path of ['../.env', '../../.env']) {
  try { process.loadEnvFile(new URL(path, import.meta.url)); } catch { /* 파일이 없으면 건너뛴다 */ }
}

let config;
try {
  config = loadConfig();
} catch (err) {
  logger.error('설정 오류로 시작하지 않습니다', { reason: err.message });
  process.exit(1);
}

const pool = createPool(config);
try {
  await checkConnection(pool);
} catch (err) {
  logger.error('DB에 연결할 수 없어 시작하지 않습니다', { errorCode: err.code });
  process.exit(1);
}
if (config.corsAllowedOrigins.length === 0) {
  logger.warn('CORS_ALLOWED_ORIGINS가 비어 있어 교차 출처 요청을 모두 거부합니다');
}

const server = createApp({ pool, logger, config, clock: createClock(config.timezone) }).listen(config.port, () => {
  logger.info('서버 시작', { port: config.port, env: config.nodeEnv, node: process.version });
});
server.on('error', (err) => {
  logger.error('서버를 시작할 수 없습니다', { errorCode: err.code, port: config.port });
  process.exit(1);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => pool.end().then(() => process.exit(0))));
}
