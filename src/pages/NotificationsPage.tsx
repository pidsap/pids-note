import DevicePushSettings from '../components/DevicePushSettings'
import { appPath } from '../lib/returnPath'
import { Bell, BookOpen, CalendarDays, CheckCheck, Megaphone, ShieldCheck } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useAppStore } from '../store/AppStore'
import { EmptyState, PageHeader } from '../components/UI'

const icons = { notice: Megaphone, class: BookOpen, event: CalendarDays, account: ShieldCheck, system: Bell }

export default function NotificationsPage() {
  const { state, markNotificationRead, markAllNotificationsRead } = useAppStore()
  const navigate = useNavigate()
  const unread = state.unreadCount ?? state.notifications.filter((item) => !item.read).length
  const open = (id: string, href: string) => { markNotificationRead(id); navigate(appPath(href, '/app/notifications')) }
  return (
    <div className="page narrow-page">
      <PageHeader title="알림함" />
      <DevicePushSettings />
      <div className="inbox-list-heading"><h2>읽지 않은 알림 {unread}개</h2>
        {unread > 0 && <button className="text-button" onClick={markAllNotificationsRead}><CheckCheck />모두 읽음</button>}
      </div>
      <section className="notification-list card">{state.notifications.length === 0 ? <EmptyState icon={Bell} title="알림이 없습니다" description="새 소식이 도착하면 이곳에 표시됩니다." /> : state.notifications.map((item) => {
        const Icon = icons[item.type]
        return <button key={item.id} className={`notification-row ${!item.read ? 'unread' : ''}`} onClick={() => open(item.id, item.href)}><span className={`notification-icon type-${item.type}`}><Icon /></span><div><span>{item.title}</span><strong>{item.body}</strong><small>{format(parseISO(item.createdAt), 'M월 d일 EEEE HH:mm', { locale: ko })}</small></div>{!item.read && <i />}</button>
      })}</section>
    </div>
  )
}
