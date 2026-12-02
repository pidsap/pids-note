import { avatarText, nameParts } from '../lib/memberName.mjs'
import {
  Bell, BookOpen, CalendarDays, CircleUserRound, Home, Image, LayoutDashboard,
  LogOut, Megaphone, MoreHorizontal, Smartphone, Users, X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { Avatar, useDialog } from './UI'

const mainNav = [
  { to: '/app', label: '홈', icon: Home, end: true },
  { to: '/app/notices', label: '공지', icon: Megaphone },
  { to: '/app/classes', label: '수업', icon: BookOpen },
  { to: '/app/events', label: '원우소식', icon: CalendarDays },
  { to: '/app/members', label: '원우', icon: Users },
]

const subNav = [
  { to: '/app/gallery', label: '사진앨범', icon: Image },
  { to: '/app/notifications', label: '알림함', icon: Bell },
  { to: '/app/settings/profile', label: '내정보', icon: CircleUserRound },
  { to: '/install', label: '앱설치안내', icon: Smartphone },
]

function NavItem({ to, label, icon: Icon, end, sidebar = false }: { to: string; label: string; icon: typeof Home; end?: boolean; sidebar?: boolean }) {
  const base = sidebar ? 'nav-item' : ''
  const contents = <><Icon aria-hidden="true" /><span>{label}</span></>
  return <NavLink to={to} end={end} className={({ isActive }) => isActive ? base + ' active' : base}>{contents}</NavLink>
}

export default function Layout() {
  const { currentUser, session, state, logout, error, clearError } = useAppStore()
  const [menuOpen, setMenuOpen] = useState(false)
  const menu = useDialog(menuOpen)
  const location = useLocation()
  const navigate = useNavigate()
  const unread = state.unreadCount ?? state.notifications.filter((item) => !item.read).length

  useEffect(() => { setMenuOpen(false); window.scrollTo(0, 0) }, [location.pathname])
  if (!currentUser || !session) return null

  const handleLogout = async () => { if (await logout()) navigate('/auth/login'); else setMenuOpen(false) }

  return (
    <div className="app-shell">
      <dialog ref={menu} id="more-menu" className="menu-layer" aria-label="더보기"
        onCancel={(event) => { event.preventDefault(); setMenuOpen(false) }}
        onClick={(event) => { if (event.target === event.currentTarget) setMenuOpen(false) }}>
        <aside className="sidebar open">
          <div className="brand-block">
            <Avatar member={currentUser} size="md" />
            <div><strong>{currentUser.name}{currentUser.isStaff ? ' 선생님' : ' 원우님'}</strong><span>{[currentUser.isStaff && '교직원', currentUser.cohort, currentUser.company].filter(Boolean).join(' · ')}</span></div>
            <button className="sidebar-close" onClick={() => setMenuOpen(false)} aria-label="메뉴 닫기"><X /></button>
          </div>
          <nav aria-label="주 메뉴" onClick={() => setMenuOpen(false)}>
            <p className="nav-label">주요 메뉴</p>
            {mainNav.map((item) => <NavItem key={item.to} {...item} sidebar />)}
            <p className="nav-label">더보기</p>
            {subNav.map((item) => <NavItem key={item.to} {...item} sidebar />)}
            {session.role === 'super_admin' && <NavItem to="/admin" label="교직원 메뉴" icon={LayoutDashboard} sidebar />}
          </nav>
          <div className="sidebar-footer">
            <button onClick={handleLogout}><LogOut size={17} />로그아웃</button>
          </div>
        </aside>
      </dialog>

      <div className="app-frame">
        <header className="topbar">
          <button className="topbar-brand" onClick={() => navigate('/app')} aria-label="개인정보·데이터전략 최고위과정 원우수첩 홈으로 이동">
            <img src="/brand/ku-handbook-shield.png" alt="" width="32" height="38" />
            <span className="handbook-name">
              <span>개인정보·데이터전략 </span>
              <strong>최고위과정 원우수첩</strong>
            </span>
          </button>
          <div className="topbar-actions">
            <button className="notification-button" onClick={() => navigate('/app/notifications')} aria-label={`알림함 · 읽지 않은 알림 ${unread} 건`}><Bell size={20} />{unread > 0 && <span aria-hidden="true">{unread}</span>}</button>
            <button className="profile-shortcut" onClick={() => navigate('/app/settings/profile')} aria-label={`내 정보 · ${currentUser.name}${currentUser.avatarUrl ? '' : ' · ' + avatarText(nameParts(currentUser.name, currentUser).givenName)}`}><span aria-hidden="true"><Avatar member={currentUser} size="sm" /></span></button>
          </div>
        </header>
        {error && <div className="global-error" role="alert"><span>{error}</span><button onClick={clearError} aria-label="오류 메시지 닫기"><X /></button></div>}
        <main className="main-content"><Outlet /></main>
      </div>

      <nav className="bottom-nav" aria-label="모바일 주 메뉴">
        {mainNav.map(item => <NavItem key={item.to} {...item} />)}
        <button aria-expanded={menuOpen} aria-controls="more-menu" onClick={() => setMenuOpen(true)}><MoreHorizontal /><span>더보기</span></button>
      </nav>
    </div>
  )
}
