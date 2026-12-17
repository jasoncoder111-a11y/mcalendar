// HTTP 클라이언트 (FE-02, PR-36, PR-37). Authorization: Bearer만 쓰고 쿠키·자격 증명을 보내지 않는다
// 액세스 토큰은 메모리, 리프레시 토큰은 localStorage에 둔다. 401이면 갱신을 한 번 시도하고 원래 요청을 다시 보낸다
import { API_BASE_URL } from './config.js';
import { logger } from '../utils/logger.js';

const REFRESH_KEY = 'tcalendar.refreshToken';

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

let accessToken = null;
let refreshing = null; // 동시에 실패한 요청은 갱신 한 번으로 합친다
let onAuthFailed = () => {};

// 갱신 실패 알림은 앱 시작 때 등록하는 콜백으로 한다 (A-03, U-11)
export function setAuthFailureHandler(handler) { onAuthFailed = handler ?? (() => {}); }
export const getRefreshToken = () => localStorage.getItem(REFRESH_KEY);
export const hasAccessToken = () => accessToken !== null;

export function setSession({ accessToken: access, refreshToken }) {
  accessToken = access;
  localStorage.setItem(REFRESH_KEY, refreshToken);
}
export function clearSession() {
  accessToken = null;
  localStorage.removeItem(REFRESH_KEY);
}

async function send(method, path, { body, token, query } = {}) {
  const url = new URL(`${API_BASE_URL}${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'omit',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '서버에 연결할 수 없습니다');
  }
  if (res.status === 204) return { status: 204, data: null };
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, data?.error?.code ?? 'UNKNOWN_ERROR', data?.error?.message ?? '요청을 처리하지 못했습니다');
  }
  return { status: res.status, data };
}

// 여러 탭이 같은 리프레시 토큰으로 동시에 갱신하면 늦은 쪽이 '재사용'으로 판정돼 세션이 폐기된다(보안 점검 #5).
// Web Locks로 탭 사이의 갱신을 한 번에 하나씩 하고, 잠금을 얻은 뒤에 저장소의 최신 토큰을 읽는다
const REFRESH_LOCK = 'tcalendar.refresh';
function refreshTokens() {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return locks?.request ? locks.request(REFRESH_LOCK, () => refreshTokensNow()) : refreshTokensNow();
}

async function refreshTokensNow() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new ApiError(401, 'AUTH_REFRESH_TOKEN_INVALID', '다시 로그인해 주세요');
  const { data } = await send('POST', '/auth/refresh', { body: { refreshToken } });
  setSession(data);
  logger.info('auth.refreshed');
  return data;
}

// 갱신 한 번으로 합친다. 실패하면 세션을 지우고 콜백을 호출한다
export function refreshOnce() {
  refreshing ??= refreshTokens()
    .catch((err) => {
      logger.warn('auth.refresh_failed', { code: err.code });
      if (err.status !== 0) { // 서버에 닿지 못한 것은 토큰 문제가 아니므로 세션을 유지한다
        clearSession();
        onAuthFailed(err);
      }
      throw err;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

// auth=false는 로그인·가입·갱신·로그아웃처럼 토큰 없이 부르는 요청이다
export async function request(method, path, { body, query, auth = true } = {}) {
  const used = auth ? accessToken : null;
  try {
    return (await send(method, path, { body, query, token: used })).data;
  } catch (err) {
    if (!(auth && err.status === 401 && getRefreshToken())) throw err;
    // 다른 요청이 이미 갱신했다면 새 토큰으로 다시 보내기만 한다
    if (accessToken === used) await refreshOnce();
    else if (refreshing) await refreshing;
    return (await send(method, path, { body, query, token: accessToken })).data;
  }
}

export const get = (path, query) => request('GET', path, { query });
export const post = (path, body) => request('POST', path, { body });
export const put = (path, body, query) => request('PUT', path, { body, query });
export const patch = (path, body) => request('PATCH', path, { body });
export const del = (path, query) => request('DELETE', path, { query });
