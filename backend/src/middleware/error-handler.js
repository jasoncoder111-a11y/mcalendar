// 오류 응답 변환의 유일한 위치 (PR-32): { error: { code, message } }
import { AppError, notFound } from '../common/errors.js';

export const notFoundHandler = (req, res, next) => next(notFound('COMMON_ROUTE_NOT_FOUND'));

export function createErrorHandler(logger) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    if (err instanceof AppError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message } });
    }
    if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
      return res.status(400).json({ error: { code: 'REQUEST_VALIDATION_FAILED', message: '요청 본문이 올바르지 않습니다' } });
    }
    // body-parser의 그 밖의 4xx(지원하지 않는 charset·encoding 등)는 500이 아니라 400 (보안 점검 #14)
    if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500 && typeof err.type === 'string') {
      return res.status(400).json({ error: { code: 'REQUEST_VALIDATION_FAILED', message: '요청 본문이 올바르지 않습니다' } });
    }
    // 스택, SQL, 내부 메시지는 응답에 넣지 않는다. 로그에는 오류 종류만 남긴다
    logger.error('unhandled error', { requestId: req.id, errorName: err?.name, errorCode: err?.code });
    res.status(500).json({ error: { code: 'COMMON_INTERNAL_ERROR', message: '서버 오류가 발생했습니다' } });
  };
}
