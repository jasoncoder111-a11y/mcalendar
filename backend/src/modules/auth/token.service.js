// 액세스 토큰(JWT HS256)과 리프레시 토큰(불투명 값) (PR-36, NFR-06)
import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';

const ALGORITHM = 'HS256'; // 검증 알고리즘은 서버에서 고정한다. 토큰 헤더의 값을 믿지 않는다

// 클레임은 sub, sid, iat, exp만 담는다
export function signAccessToken(config, { userId, sessionId }) {
  return jwt.sign({ sid: sessionId }, config.jwtSecret, {
    algorithm: ALGORITHM,
    subject: String(userId),
    expiresIn: config.accessTtlSeconds,
  });
}

// 유효하면 { userId, sessionId }, 아니면 null
export function verifyAccessToken(config, token) {
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: [ALGORITHM] });
    const userId = Number(payload.sub);
    if (!Number.isSafeInteger(userId) || typeof payload.sid !== 'string') return null;
    return { userId, sessionId: payload.sid };
  } catch {
    return null;
  }
}

export const generateRefreshToken = () => randomBytes(32).toString('base64url');

export const hashRefreshToken = (token) => createHash('sha256').update(token).digest();
