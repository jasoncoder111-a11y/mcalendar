// 로그인 후 공통 틀: 내비게이션 + 본문. features를 아는 조립 계층이라 components/ 밖에 둔다 (PR-15)
import { Outlet } from 'react-router-dom';
import NavBar from './components/NavBar.jsx';
import { useAuth } from './features/auth/AuthContext.jsx';
import './AppShell.css';

export default function AppShell() {
  const { user, logOut } = useAuth();
  return (
    <div className="app-shell">
      <NavBar email={user?.email} onLogOut={logOut} />
      <div className="app-shell__body"><Outlet /></div>
    </div>
  );
}
