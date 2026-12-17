// 헬스 체크 항목 (PR-35). 각 항목은 { name, check() } 이고 check()는 실패하면 던진다

export const CHECK_TIMEOUT_MS = 3000;

// 데이터베이스: 연결 확보 시간(acquireMs)과 SELECT 1 왕복 시간(queryMs)을 나눠 재서
// API 서버와 DB 서버 사이의 통신 지연을 확인한다. 풀 상태도 함께 돌려준다
export const createDatabaseCheck = (pool) => ({
  name: 'database',
  async check() {
    const acquireStarted = process.hrtime.bigint();
    const client = await pool.connect();
    const acquireMs = elapsedMs(acquireStarted);
    try {
      const queryStarted = process.hrtime.bigint();
      await client.query('SELECT 1');
      return {
        acquireMs,
        queryMs: elapsedMs(queryStarted),
        pool: { total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount },
      };
    } finally {
      client.release();
    }
  },
});

// 외부 API: 응답을 받고 상태 코드가 5xx가 아니면 정상으로 본다 (4xx는 서버가 살아 있다는 뜻)
export function createHttpCheck({ name, url }, fetchFn = fetch) {
  return {
    name,
    async check(signal) {
      const res = await fetchFn(url, { method: 'GET', signal, redirect: 'manual' });
      if (res.status >= 500) throw new Error(`upstream status ${res.status}`);
    },
  };
}

// 한 항목을 시간 제한 안에서 실행한다. 오류 내용은 결과에 담지 않는다(인증 없는 응답에 내부 정보를 싣지 않는다)
export async function runCheck({ name, check }, { timeoutMs = CHECK_TIMEOUT_MS, logger } = {}) {
  const started = process.hrtime.bigint();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const details = await Promise.race([
      check(controller.signal),
      new Promise((_, reject) => { controller.signal.addEventListener('abort', () => reject(new Error('timeout'))); }),
    ]);
    return { name, status: 'up', latencyMs: elapsedMs(started), ...details };
  } catch (err) {
    logger?.warn('health.check.failed', { dependency: name, reason: err.name === 'AbortError' ? 'timeout' : err.message });
    return { name, status: 'down', latencyMs: elapsedMs(started) };
  } finally {
    clearTimeout(timer);
  }
}

const elapsedMs = (started) => Math.round(Number(process.hrtime.bigint() - started) / 1e4) / 100;
