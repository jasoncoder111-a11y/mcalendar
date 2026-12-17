// 인증 API (FR-01). 비밀번호와 토큰은 로그에 남기지 않는다
import { ApiError, clearSession, getRefreshToken, request, setSession, refreshOnce } from './client.js';
import { logger, maskEmail } from '../utils/logger.js';

export async function signUp(email, password) {
  const user = await request('POST', '/auth/signup', { body: { email, password }, auth: false });
  logger.info('auth.signup', { email: maskEmail(email) });
  return user;
}

export async function logIn(email, password) {
  const data = await request('POST', '/auth/login', { body: { email, password }, auth: false });
  setSession(data);
  logger.info('auth.login', { email: maskEmail(email) });
  return data.user;
}

// 서버 호출이 실패해도 이 기기의 세션은 지운다
export async function logOut() {
  const refreshToken = getRefreshToken();
  try {
    if (refreshToken) await request('POST', '/auth/logout', { body: { refreshToken }, auth: false });
  } catch { /* 이미 폐기된 세션이어도 로그아웃으로 본다 (Q-15) */ }
  clearSession();
  logger.info('auth.logout');
}

// 앱 시작 때 저장된 리프레시 토큰으로 로그인 상태를 복원한다 (FR-01의 10번)
export async function restoreSession() {
  if (!getRefreshToken()) return null;
  try {
    return (await refreshOnce()).user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 0) throw err; // 서버가 꺼져 있으면 토큰을 지우지 않았으므로 호출자가 재시도 안내
    return null;
  }
}
