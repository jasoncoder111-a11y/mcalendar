// 가입, 로그인, 토큰 갱신, 로그아웃 (FR-01, NFR-06, PR-36)
import { conflict, unauthorized } from '../../common/errors.js';
import { maskEmail } from '../../common/mask.js';
import { withTransaction } from '../../db/transaction.js';
import { insertDefaultCategory } from '../categories/category.repository.js';
import { hashPassword, verifyPassword, verifyAgainstDummy } from './password.js';
import { findUserByEmail, findUserById, insertUser } from './user.repository.js';
import * as sessions from './session.repository.js';
import { generateRefreshToken, hashRefreshToken, signAccessToken } from './token.service.js';

const UNIQUE_VIOLATION = '23505';

const publicUser = (user) => ({ id: user.id, email: user.email }); // 허용 필드 목록 (PR-30)

export function createAuthService({ pool, config, logger }) {
  async function issueTokens(db, user, sessionId) {
    const refreshToken = generateRefreshToken();
    await sessions.insertRefreshToken(db, {
      sessionId, tokenHash: hashRefreshToken(refreshToken), ttlSeconds: config.refreshTtlSeconds,
    });
    const accessToken = signAccessToken(config, { userId: user.id, sessionId });
    return { accessToken, refreshToken, user: publicUser(user) };
  }

  // 가입과 '기본' 카테고리 생성은 한 트랜잭션 (BR-03, PR-13)
  async function signUp({ email, password }) {
    const passwordHash = await hashPassword(password);
    try {
      const user = await withTransaction(pool, async (client) => {
        const created = await insertUser(client, { email, passwordHash });
        await insertDefaultCategory(client, created.id);
        return created;
      });
      logger.info('auth.signup', { userId: user.id, email: maskEmail(email) });
      return publicUser(user);
    } catch (err) {
      if (err.code === UNIQUE_VIOLATION && err.constraint === 'uq_users_email') {
        logger.warn('auth.signup.duplicate', { email: maskEmail(email) });
        throw conflict('AUTH_EMAIL_DUPLICATE', '이미 가입된 이메일입니다');
      }
      throw err;
    }
  }

  // 이메일 없음과 비밀번호 불일치를 구분하지 않는다 (PR-30)
  async function logIn({ email, password }) {
    const user = await findUserByEmail(pool, email);
    const ok = user ? await verifyPassword(password, user.password_hash) : (await verifyAgainstDummy(password), false);
    if (!ok) {
      logger.warn('auth.login.failed', { email: maskEmail(email) });
      throw unauthorized('AUTH_INVALID_CREDENTIALS', '이메일 또는 비밀번호가 올바르지 않습니다');
    }
    const tokens = await withTransaction(pool, async (client) => {
      const sessionId = await sessions.createSession(client, user.id);
      return { sessionId, ...(await issueTokens(client, user, sessionId)) };
    });
    logger.info('auth.login', { userId: user.id, sessionId: tokens.sessionId });
    const { sessionId, ...body } = tokens;
    return body;
  }

  // 회전: 받은 토큰을 교체하고 새 토큰을 준다. 이미 교체된 토큰의 재사용은 세션을 폐기한다 (FR-01의 9번, D-10)
  async function refresh(refreshToken) {
    const tokenHash = hashRefreshToken(refreshToken);
    const outcome = await withTransaction(pool, async (client) => {
      const replaced = await sessions.markRefreshTokenReplaced(client, tokenHash);
      if (replaced) {
        const user = await findUserById(client, replaced.user_id);
        return { kind: 'ok', sessionId: replaced.session_id, tokens: await issueTokens(client, user, replaced.session_id) };
      }
      const existing = await sessions.findRefreshToken(client, tokenHash);
      if (existing?.replaced_at) {
        await sessions.revokeSession(client, existing.session_id); // 커밋해야 하므로 던지지 않고 결과로 돌려준다
        return { kind: 'reuse', sessionId: existing.session_id };
      }
      return { kind: 'invalid' };
    });
    if (outcome.kind === 'reuse') {
      logger.warn('auth.refresh.reuse_detected', { sessionId: outcome.sessionId });
    }
    if (outcome.kind !== 'ok') {
      throw unauthorized('AUTH_REFRESH_TOKEN_INVALID', '다시 로그인해 주세요');
    }
    logger.info('auth.refresh', { userId: outcome.tokens.user.id, sessionId: outcome.sessionId });
    return outcome.tokens;
  }

  // 요청한 세션만 폐기한다. 이미 폐기됐거나 모르는 토큰이어도 성공으로 처리한다 (FR-01의 8번, 11번, Q-15)
  async function logOut(refreshToken) {
    const existing = await sessions.findRefreshToken(pool, hashRefreshToken(refreshToken));
    if (existing && await sessions.revokeSession(pool, existing.session_id)) {
      logger.info('auth.logout', { sessionId: existing.session_id });
    }
  }

  return { signUp, logIn, refresh, logOut };
}
