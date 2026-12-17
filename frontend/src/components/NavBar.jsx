// WF 3.1 내비게이션: 데스크톱은 상단 바, 모바일은 상단 로고줄과 하단 탭(제안)
import { NavLink } from 'react-router-dom';
import ThemeToggle from './ThemeToggle.jsx';
import './NavBar.css';

const MENUS = [
  { to: '/list', label: '목록' },
  { to: '/calendar', label: '캘린더' },
  { to: '/categories', label: '카테고리' },
  { to: '/share', label: '공유' },
];

// 도메인을 모르는 표시 컴포넌트: 사용자 이메일과 로그아웃 동작을 받는다
export default function NavBar({ email, onLogOut }) {
  const links = MENUS.map((m) => (
    <NavLink key={m.to} to={m.to} className={({ isActive }) => `nav__link${isActive ? ' is-active' : ''}`}>{m.label}</NavLink>
  ));
  return (
    <>
      <header className="topbar">
        <span className="topbar__brand">TCalendar</span>
        <nav className="topbar__menu" aria-label="주 메뉴">{links}</nav>
        <div className="topbar__user">
          <span className="topbar__email">{email}</span>
          <ThemeToggle />
          <button type="button" className="btn" onClick={onLogOut}>로그아웃</button>
        </div>
      </header>
      <nav className="tabbar" aria-label="하단 메뉴">{links}</nav>
    </>
  );
}
