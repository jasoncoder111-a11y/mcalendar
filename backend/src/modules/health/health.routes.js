// 인증 없는 헬스 체크 (PR-35): 프로세스, 데이터베이스, 설정된 외부 API의 상태를 돌려준다
import { Router } from 'express';
import { runCheck } from './health.checks.js';

export function createHealthRouter({ checks, logger, timeoutMs }) {
  const router = Router();
  router.get('/health', async (req, res) => {
    const results = await Promise.all(checks.map((c) => runCheck(c, { logger, timeoutMs })));
    const healthy = results.every((r) => r.status === 'up');
    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      checks: Object.fromEntries(results.map(({ name, ...rest }) => [name, rest])),
    });
  });
  return router;
}
