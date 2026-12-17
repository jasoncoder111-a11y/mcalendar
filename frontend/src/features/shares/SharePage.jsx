// 공유 화면 탭 컨테이너: /share(보낸 요청), /share/received(받은 요청), /share/manage(공유 관리)
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import SentRequestsTab from './SentRequestsTab.jsx';
import ReceivedRequestsTab from './ReceivedRequestsTab.jsx';
import SharedManageTab from './SharedManageTab.jsx';
import './SharePage.css';

const TABS = [
  { to: '/share', label: '보낸 요청', end: true },
  { to: '/share/received', label: '받은 요청' },
  { to: '/share/manage', label: '공유 관리' },
];

export default function SharePage() {
  return (
    <main className="share-page">
      <nav className="share-tabs" aria-label="공유 메뉴">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end} className="share-tabs__tab">{t.label}</NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<SentRequestsTab />} />
        <Route path="received" element={<ReceivedRequestsTab />} />
        <Route path="manage" element={<SharedManageTab />} />
        <Route path="*" element={<Navigate to="/share" replace />} />
      </Routes>
    </main>
  );
}
