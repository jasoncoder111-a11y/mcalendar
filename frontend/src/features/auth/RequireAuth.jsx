// 로그인하지 않으면 WF-01로 보낸다 (FR-01의 3번)
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

export default function RequireAuth({ children }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <p className="boot" role="status">불러오는 중…</p>;
  if (status === 'anon') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}
