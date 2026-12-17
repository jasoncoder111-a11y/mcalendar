// 1단계 권한: 토큰 서명·알고리즘·만료와 세션 유효성 확인 (FR-01의 3·5·7번, PR-10, PR-36)
import { unauthorized } from '../common/errors.js';
import { verifyAccessToken } from '../modules/auth/token.service.js';
import { isSessionActive } from '../modules/auth/session.repository.js';

const BEARER = /^Bearer (\S+)$/;
const reject = () => unauthorized('AUTH_UNAUTHENTICATED', '인증이 필요합니다');

export function createAuthenticate({ pool, config }) {
  return async (req, res, next) => {
    try {
      const match = BEARER.exec(req.get('Authorization') ?? '');
      const claims = match && verifyAccessToken(config, match[1]);
      if (!claims || !(await isSessionActive(pool, claims.sessionId, claims.userId))) return next(reject());
      req.user = { id: claims.userId, sessionId: claims.sessionId }; // 사용자 식별은 토큰에서만 얻는다
      next();
    } catch (err) {
      next(err);
    }
  };
}
