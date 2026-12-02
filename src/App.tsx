import {lazy,Suspense} from 'react'
import { demoMode } from './lib/api'
import { KakaoLogin } from './pages/KakaoLogin'
import { useReturnPath } from './lib/returnPath'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAppStore } from './store/AppStore'
const demoPages = import.meta.env.DEV && demoMode ? await import('./pages/demoPages') : null
const Layout = demoPages ? demoPages.Layout : lazy(() => import('./components/Layout'))
const DashboardPage = demoPages ? demoPages.DashboardPage : lazy(()=>import('./pages/DashboardPage'))
const NoticesPage = demoPages ? demoPages.NoticesPage : lazy(()=>import('./pages/NoticesPage'))
const NoticeDetailPage = demoPages ? demoPages.NoticeDetailPage : lazy(()=>import('./pages/NoticesPage').then(m=>({default:m.NoticeDetailPage})))
const ClassesPage = demoPages ? demoPages.ClassesPage : lazy(()=>import('./pages/ClassesPage'))
const ClassDetailPage = demoPages ? demoPages.ClassDetailPage : lazy(()=>import('./pages/ClassesPage').then(m=>({default:m.ClassDetailPage})))
const MembersPage = demoPages ? demoPages.MembersPage : lazy(()=>import('./pages/MembersPage'))
const MemberDetailPage = demoPages ? demoPages.MemberDetailPage : lazy(()=>import('./pages/MembersPage').then(m=>({default:m.MemberDetailPage})))
const GalleryPage = demoPages ? demoPages.GalleryPage : lazy(()=>import('./pages/GalleryPage'))
const EventsPage = demoPages ? demoPages.EventsPage : lazy(()=>import('./pages/EventsPage'))
const EventDetailPage = demoPages ? demoPages.EventDetailPage : lazy(()=>import('./pages/EventsPage').then(m=>({default:m.EventDetailPage})))
const NotificationsPage = demoPages ? demoPages.NotificationsPage : lazy(()=>import('./pages/NotificationsPage'))
const SettingsPage = demoPages ? demoPages.SettingsPage : lazy(()=>import('./pages/SettingsPage'))
const AdminPage = demoPages ? demoPages.AdminPage : lazy(()=>import('./pages/AdminPage'))
const InstallPage = demoPages ? demoPages.InstallPage : lazy(()=>import('./pages/InstallPage'))
const LegalPage = demoPages ? demoPages.LegalPage : lazy(()=>import('./pages/LegalPage'))
const OnboardingPage = demoPages ? demoPages.OnboardingPage : lazy(()=>import('./pages/OnboardingPage'))

function Protected({ children, admin = false, allowOnboarding = false }: { children: React.ReactNode; admin?: boolean; allowOnboarding?: boolean }) {
  const { session, initialized, needsOnboarding } = useAppStore()
  const location = useLocation()
  const back = { returnTo: location.pathname + location.search + location.hash }
  if (!initialized) return <div className="app-loading" role="status" aria-label="불러오는 중"><img src="/brand/ku-security-logo-crimson.png" alt="" /></div>
  const adminPath = admin || /^\/admin(?:\/|$)/i.test(location.pathname)
  if (adminPath && session?.role !== 'super_admin') return <Navigate to={session ? '/app' : '/auth/login'} replace />
  if (!session) return <Navigate to="/auth/login" state={back} replace />
  if (needsOnboarding && !allowOnboarding) return <Navigate to="/onboarding" state={back} replace />
  return children
}

export default function App() {
  const { session, initialized, viewLocation, needsOnboarding, stage } = useAppStore()
  const returnTo = useReturnPath()
  const location = useLocation()
  if (!initialized) return <div className="app-loading" role="status" aria-label="불러오는 중"><img src="/brand/ku-security-logo-crimson.png" alt="" /></div>
  return (
    <Suspense fallback={<div className="app-loading" role="status" aria-label="불러오는 중" />}><Routes location={viewLocation}>
      <Route path="/" element={<Navigate to={session ? '/app' : '/auth/login'} replace />} />
      <Route path="/auth/login" element={session ? <Navigate to={returnTo} replace /> : demoPages ? <demoPages.LoginPage /> : <KakaoLogin />} />
      <Route path="/staff" element={session?.role === 'super_admin' || (demoMode && session) ? <Navigate to={needsOnboarding ? '/onboarding' : '/app'} replace /> : <KakaoLogin staff />} />
      <Route path="/auth/staff" element={<Navigate to="/staff" replace />} />
      <Route path="/auth/mfa" element={<Navigate to={session ? '/app' : '/auth/login'} replace />} />
      <Route path="/auth/register" element={session ? <Navigate to="/app" replace /> : demoPages ? <demoPages.RegisterPage /> : <KakaoLogin />} />
      <Route path="/auth/forgot-password" element={demoPages ? <demoPages.ForgotPasswordPage /> : <KakaoLogin />} />
      <Route path="/auth/update-password" element={demoPages ? <demoPages.UpdatePasswordPage /> : <KakaoLogin />} />
      <Route path="/legal/privacy" element={<LegalPage type="privacy" />} />
      <Route path="/legal/terms" element={<LegalPage type="terms" />} />
      <Route path="/install" element={<InstallPage />} />
      <Route path="/onboarding" element={<Protected allowOnboarding>{stage === 'ready' ? <Navigate to={returnTo} replace /> : <OnboardingPage />}</Protected>} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/app" element={<DashboardPage />} />
        <Route path="/app/notices" element={<NoticesPage />} />
        <Route path="/app/notices/:noticeId" element={<NoticeDetailPage />} />
        <Route path="/app/classes" element={<ClassesPage />} />
        <Route path="/app/classes/:classId" element={<ClassDetailPage />} />
        <Route path="/app/members" element={<MembersPage key={location.key} />} />
        <Route path="/app/members/:memberId" element={<MemberDetailPage />} />
        <Route path="/app/gallery" element={<GalleryPage />} />
        <Route path="/app/events" element={<EventsPage />} />
        <Route path="/app/events/:eventId" element={<EventDetailPage />} />
        <Route path="/app/notifications" element={<NotificationsPage />} />
        <Route path="/app/settings/:section" element={<SettingsPage />} />
        <Route path="/admin/*" element={<Protected admin><AdminPage /></Protected>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></Suspense>
  )
}
