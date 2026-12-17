// WF-01 로그인·가입
import ThemeToggle from '../../components/ThemeToggle.jsx';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';
import './LoginPage.css';

const ERROR_TEXT = {
  AUTH_INVALID_CREDENTIALS: '이메일 또는 비밀번호가 올바르지 않습니다',
  AUTH_EMAIL_DUPLICATE: '이미 가입된 이메일입니다',
  NETWORK_ERROR: '서버에 연결할 수 없습니다. 잠시 뒤 다시 시도해 주세요',
};

export default function LoginPage() {
  const { status, logIn, signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  if (status === 'authed') return <Navigate to="/calendar" replace />;

  const switchTab = (next) => { setTab(next); setError(''); setNotice(''); setPassword(''); };

  async function submit(e) {
    e.preventDefault();
    setError(''); setNotice(''); setBusy(true);
    try {
      if (tab === 'signup') {
        await signUp(email, password);
        setTab('login'); setPassword('');
        setNotice('가입이 완료되었습니다. 로그인해 주세요'); // 가입 완료 뒤 로그인 탭으로 전환(제안)
      } else {
        await logIn(email, password);
        navigate(location.state?.from ?? '/calendar', { replace: true }); // 첫 화면은 캘린더(G-04, 제안)
      }
    } catch (err) {
      setError(ERROR_TEXT[err.code] ?? err.message ?? '요청을 처리하지 못했습니다');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <div className="login__theme"><ThemeToggle /></div>
      <h1 className="login__brand">TCalendar</h1>
      <section className="login__card">
        <div className="tabs" role="tablist" aria-label="로그인 또는 가입">
          <button type="button" role="tab" aria-selected={tab === 'login'} className="tabs__tab" onClick={() => switchTab('login')}>로그인</button>
          <button type="button" role="tab" aria-selected={tab === 'signup'} className="tabs__tab" onClick={() => switchTab('signup')}>가입</button>
        </div>
        <form onSubmit={submit} noValidate>
          <label className="field">
            <span className="field__label">이메일</span>
            <input className="field__input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="field">
            <span className="field__label">비밀번호</span>
            <input className="field__input" type="password" autoComplete={tab === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {tab === 'signup' && <p className="login__hint">비밀번호는 8자 이상이어야 합니다</p>}
          {notice && <p className="login__notice" role="status">{notice}</p>}
          <p className="login__error" role="alert">{error}</p>
          <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{tab === 'signup' ? '가입' : '로그인'}</button>
        </form>
      </section>
    </main>
  );
}
