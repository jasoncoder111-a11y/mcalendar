// 로그인 상태 보관. 앱 시작 시 저장된 리프레시 토큰으로 복원하고(FR-01의 10번), 갱신 실패 알림을 받는다
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as authApi from '../../api/auth.js';
import { setAuthFailureHandler } from '../../api/client.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null }); // loading | authed | anon

  useEffect(() => {
    // 갱신이 실패하면 로그인 화면으로 보낸다 (FR-01의 7번, A-03)
    setAuthFailureHandler(() => setState({ status: 'anon', user: null }));
    let alive = true;
    authApi.restoreSession()
      .then((user) => alive && setState(user ? { status: 'authed', user } : { status: 'anon', user: null }))
      .catch(() => alive && setState({ status: 'anon', user: null }));
    return () => { alive = false; setAuthFailureHandler(null); };
  }, []);

  const logIn = useCallback(async (email, password) => {
    const user = await authApi.logIn(email, password);
    setState({ status: 'authed', user });
  }, []);
  const logOut = useCallback(async () => {
    await authApi.logOut();
    setState({ status: 'anon', user: null });
  }, []);

  const value = useMemo(() => ({ ...state, logIn, logOut, signUp: authApi.signUp }), [state, logIn, logOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
