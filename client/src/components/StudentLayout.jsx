import { Suspense } from 'react';
import PageSkeleton from './PageSkeleton.jsx';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import useNotifications from '../notifications/useNotifications.js';
import TabBar from './TabBar.jsx';
import MobileHeader from './MobileHeader.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import FestiveToggle from './FestiveToggle.jsx';
import { useUsageTracking } from '../analytics/useUsageTracking.js';
import ChatInviteToast from '../chat/ChatInviteToast.jsx';

const tabs = [
  { to: '/student', label: 'Нүүр', icon: 'home', end: true },
  { to: '/student/dashboard', label: 'Ахиц', icon: 'chart' },
  { to: '/student/profile', label: 'Профайл', icon: 'users' },
  { to: '/student/history', label: 'Түүх', icon: 'clock' },
  { to: '/student/payment', label: 'Төлбөр', icon: 'card' },
];

export default function StudentLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const notificationState = useNotifications(user?.id);
  const unread = notificationState.unreadCount;
  useUsageTracking(user?.id, user?.role === 'STUDENT' && (pathname === '/student' || pathname.startsWith('/student/')));

  if (pathname === '/student/chat') return <div className="student-chat-screen"><ChatInviteToast /><Suspense fallback={<PageSkeleton />}><Outlet context={{ notificationState }} /></Suspense></div>;

  return (
    <div className="app-shell">
      <ChatInviteToast />
      <aside className="sidebar">
        <div className="brand">Work<span>·</span>Ahead</div>
        <div className="nav-section">Оюутан</div>
        <NavLink to="/student" end className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>Нүүр</NavLink>
        <NavLink to="/student/dashboard" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>Миний ахиц</NavLink>
        <NavLink to="/student/bookmarks" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>Хадгалсан асуулт</NavLink>
        <NavLink to="/student/history" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>Шалгалтын түүх</NavLink>
        <NavLink to="/student/notifications" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
          Мэдэгдэл{unread > 0 && <span className="nav-dot" title="Шинэ мэдэгдэл байна" />}
        </NavLink>
        <NavLink to="/student/profile" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>Профайл</NavLink>
        <div style={{ marginTop: 'auto' }}>
          <div className="small muted" style={{ padding: '0 12px 8px' }}>
            {user?.name}
            {user?.program && <> · {user.program.name}</>}
          </div>
          <div style={{ padding: '0 12px 6px', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <ThemeToggle />
            <FestiveToggle />
          </div>
          <button className="nav-item" style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer' }}
            onClick={() => { logout(); navigate('/login'); }}>
            Гарах
          </button>
        </div>
      </aside>

      <div className="main-col">
        <MobileHeader
          hasUnreadNotifications={unread > 0}
          onBellClick={() => navigate('/student/notifications')}
        />
        <main className={`content${pathname.startsWith('/student/dashboard') ? ' dashboard-content' : pathname === '/student/chat' ? ' chat-content' : pathname === '/student/profile' ? ' profile-content' : pathname === '/student/payment' ? ' payment-content' : /^\/student\/(?:(?:u|p|exam|attempt)\/|(?:review|history)$)/.test(pathname) ? ' study-content' : ''}`}>
          <div className="page-enter" key={location.pathname}>
            <Suspense fallback={<PageSkeleton />}><Outlet context={{ notificationState }} /></Suspense>
          </div>
        </main>
      </div>

      <TabBar items={tabs} />
    </div>
  );
}
