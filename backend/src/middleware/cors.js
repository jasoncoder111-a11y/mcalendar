// 허용 출처 검사 (NFR-07, PR-37). CORS_ALLOWED_ORIGINS 목록이 유일한 기준이다
import { forbidden } from '../common/errors.js';

const ALLOWED_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS'; // PUT: 일정 수정, 완료, 공유 카테고리 변경
const ALLOWED_HEADERS = 'Authorization, Content-Type';
const PREFLIGHT_MAX_AGE_SECONDS = '600';

export function createCors(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  return (req, res, next) => {
    const origin = req.get('Origin');
    if (origin === undefined) return next(); // 모바일 앱 등은 CORS 대상이 아니다. 토큰으로만 판단
    if (!allowed.has(origin)) return next(forbidden('ORIGIN_NOT_ALLOWED', '허용되지 않은 출처입니다')); // 허용 헤더를 붙이지 않는다
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.vary('Origin'); // 자격 증명(쿠키)은 허용하지 않는다: Allow-Credentials를 보내지 않는다
    if (req.method === 'OPTIONS' && req.get('Access-Control-Request-Method')) {
      res.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS);
      res.setHeader('Access-Control-Allow-Headers', ALLOWED_HEADERS);
      res.setHeader('Access-Control-Max-Age', PREFLIGHT_MAX_AGE_SECONDS);
      return res.status(204).end();
    }
    next();
  };
}
