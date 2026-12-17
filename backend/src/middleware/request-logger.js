// 요청 로그 (PR-33): 요청 id, 메서드, 경로, 상태, 처리 시간, 사용자 id만 남긴다
import { randomUUID } from 'node:crypto';

export function createRequestLogger(logger) {
  return (req, res, next) => {
    const start = process.hrtime.bigint();
    req.id = randomUUID();
    res.setHeader('X-Request-Id', req.id);
    res.on('finish', () => {
      const status = res.statusCode;
      const level = status === 401 || status === 403 || status === 404 ? 'warn' : status >= 500 ? 'error' : 'info';
      logger[level]('request', {
        requestId: req.id,
        method: req.method,
        path: req.originalUrl.split('?')[0], // 쿼리 문자열은 남기지 않는다
        status,
        durationMs: Number(process.hrtime.bigint() - start) / 1e6,
        userId: req.user?.id ?? null,
      });
    });
    next();
  };
}
