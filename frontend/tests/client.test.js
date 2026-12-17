import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { request, setSession, clearSession, getRefreshToken, setAuthFailureHandler, ApiError } = await import('../src/api/client.js');
const { logIn, logOut, restoreSession } = await import('../src/api/auth.js');

const json = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status });
let fetchMock;
const calls = () => fetchMock.mock.calls.map(([url, init]) => ({ path: new URL(url).pathname, init }));

beforeEach(() => {
  store.clear();
  clearSession();
  setAuthFailureHandler(null);
  fetchMock = vi.fn();
  globalThis.fetch = fetchMock;
});

describe('FR-01-6 토큰 갱신', () => {
  it('Authorization 헤더만 붙이고 쿠키·자격 증명을 쓰지 않는다', async () => {
    setSession({ accessToken: 'A1', refreshToken: 'R1' });
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await request('GET', '/categories');
    const { init } = calls()[0];
    expect(init.headers.Authorization).toBe('Bearer A1');
    expect(init.credentials).toBe('omit');
    expect(JSON.stringify(init)).not.toMatch(/cookie/i);
  });

  it('요청 3개가 동시에 401을 받아도 갱신은 1번이고 원래 요청이 다시 성공한다', async () => {
    setSession({ accessToken: 'OLD', refreshToken: 'R1' });
    fetchMock.mockImplementation(async (url, init) => {
      const path = new URL(url).pathname;
      if (path.endsWith('/auth/refresh')) return json(200, { accessToken: 'NEW', refreshToken: 'R2', user: { id: 1 } });
      return init.headers.Authorization === 'Bearer NEW' ? json(200, { path }) : json(401, { error: { code: 'AUTH_UNAUTHENTICATED', message: 'x' } });
    });
    const results = await Promise.all([request('GET', '/a'), request('GET', '/b'), request('GET', '/c')]);
    expect(results.map((r) => r.path.split('/').pop())).toEqual(['a', 'b', 'c']);
    expect(calls().filter((c) => c.path.endsWith('/auth/refresh'))).toHaveLength(1);
    expect(getRefreshToken()).toBe('R2');
  });
});

describe('FR-01-7 갱신 실패', () => {
  it('갱신이 거부되면 세션을 지우고 콜백을 호출한다', async () => {
    const onFail = vi.fn();
    setAuthFailureHandler(onFail);
    setSession({ accessToken: 'OLD', refreshToken: 'R1' });
    fetchMock.mockImplementation(async (url) => (new URL(url).pathname.endsWith('/auth/refresh')
      ? json(401, { error: { code: 'AUTH_REFRESH_TOKEN_INVALID', message: '다시 로그인해 주세요' } })
      : json(401, { error: { code: 'AUTH_UNAUTHENTICATED', message: 'x' } })));
    await expect(request('GET', '/categories')).rejects.toMatchObject({ status: 401 });
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(getRefreshToken()).toBeNull();
  });

  it('서버에 연결하지 못하면 세션을 유지하고 콜백을 호출하지 않는다', async () => {
    const onFail = vi.fn();
    setAuthFailureHandler(onFail);
    setSession({ accessToken: 'OLD', refreshToken: 'R1' });
    fetchMock.mockImplementation(async (url) => {
      if (new URL(url).pathname.endsWith('/auth/refresh')) throw new TypeError('network');
      return json(401, { error: { code: 'AUTH_UNAUTHENTICATED', message: 'x' } });
    });
    await expect(request('GET', '/categories')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(onFail).not.toHaveBeenCalled();
    expect(getRefreshToken()).toBe('R1');
  });

  it('리프레시 토큰이 없으면 갱신 없이 401을 그대로 던진다', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { error: { code: 'AUTH_UNAUTHENTICATED', message: '인증이 필요합니다' } }));
    await expect(request('GET', '/categories')).rejects.toMatchObject({ code: 'AUTH_UNAUTHENTICATED' });
    expect(calls()).toHaveLength(1);
  });
});

describe('오류 형식', () => {
  it('서버 오류를 { code, message }로 바꾸고 204는 null이다', async () => {
    fetchMock.mockResolvedValueOnce(json(409, { error: { code: 'CATEGORY_NAME_DUPLICATE', message: '이미 있습니다' } }));
    const err = await request('POST', '/categories', { body: { name: 'x' } }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect([err.status, err.code, err.message]).toEqual([409, 'CATEGORY_NAME_DUPLICATE', '이미 있습니다']);
    fetchMock.mockResolvedValueOnce(json(204, null));
    expect(await request('DELETE', '/schedules/1')).toBeNull();
  });

  it('본문이 JSON이 아니어도 UNKNOWN_ERROR로 바꾸고 쿼리 문자열을 붙인다', async () => {
    fetchMock.mockResolvedValueOnce(new Response('oops', { status: 500 }));
    await expect(request('GET', '/x')).rejects.toMatchObject({ code: 'UNKNOWN_ERROR', status: 500 });
    fetchMock.mockResolvedValueOnce(json(200, {}));
    await request('GET', '/schedules', { query: { from: '2026-12-01', empty: '', none: null } });
    expect(new URL(fetchMock.mock.calls[1][0]).search).toBe('?from=2026-12-01');
  });
});

describe('FR-01-10 세션 복원과 로그아웃', () => {
  it('저장된 리프레시 토큰으로 복원하고 없으면 null이다', async () => {
    expect(await restoreSession()).toBeNull();
    store.set('tcalendar.refreshToken', 'R1');
    fetchMock.mockResolvedValueOnce(json(200, { accessToken: 'A', refreshToken: 'R2', user: { id: 7, email: 'a@x.com' } }));
    expect(await restoreSession()).toEqual({ id: 7, email: 'a@x.com' });
    expect(getRefreshToken()).toBe('R2');
  });

  it('로그인은 토큰을 보관하고 로그아웃은 서버 오류와 관계없이 지운다', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { accessToken: 'A', refreshToken: 'R1', user: { id: 1, email: 'a@x.com' } }));
    expect(await logIn('a@x.com', 'pw-123456')).toEqual({ id: 1, email: 'a@x.com' });
    expect(getRefreshToken()).toBe('R1');
    fetchMock.mockRejectedValueOnce(new TypeError('network'));
    await logOut();
    expect(getRefreshToken()).toBeNull();
  });

  it('갱신 거부로 복원에 실패하면 null이다', async () => {
    store.set('tcalendar.refreshToken', 'BAD');
    fetchMock.mockResolvedValueOnce(json(401, { error: { code: 'AUTH_REFRESH_TOKEN_INVALID', message: 'x' } }));
    expect(await restoreSession()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });
});

describe('보안 점검 #5 탭 사이 갱신', () => {
  it('갱신은 Web Locks 잠금 안에서 하고, 잠금을 얻은 뒤의 최신 리프레시 토큰을 보낸다', async () => {
    setSession({ accessToken: 'OLD', refreshToken: 'R1' });
    let lockName = null;
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: async (name, fn) => {
      lockName = name;
      store.set('tcalendar.refreshToken', 'R-FROM-OTHER-TAB'); // 다른 탭이 먼저 갱신해 저장한 값
      return fn();
    } } } });
    fetchMock.mockImplementation(async (url, init) => {
      if (new URL(url).pathname.endsWith('/auth/refresh')) return json(200, { accessToken: 'NEW', refreshToken: 'R3', user: { id: 1 } });
      return init.headers.Authorization === 'Bearer NEW' ? json(200, {}) : json(401, { error: { code: 'AUTH_UNAUTHENTICATED', message: 'x' } });
    });
    await request('GET', '/a');
    const refreshCall = calls().find((c) => c.path.endsWith('/auth/refresh'));
    expect(lockName).toBe('tcalendar.refresh');
    expect(JSON.parse(refreshCall.init.body).refreshToken).toBe('R-FROM-OTHER-TAB');
    delete globalThis.navigator;
  });
});
