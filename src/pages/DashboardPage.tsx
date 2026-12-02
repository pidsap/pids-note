import { eventDateTime } from '../lib/eventDate'
import DevicePushSettings from '../components/DevicePushSettings'
import { BookOpen, CalendarDays, ChevronRight, Clock3, Image, MapPin, Megaphone, Search, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { useAppStore } from '../store/AppStore'
import { EmptyState, SectionHeader } from '../components/UI'

function upcoming<T>(items: T[], start: (item: T) => string) {
  const now = Date.now()
  return items.map(item => ({ item, at: Date.parse(start(item) + '+09:00') }))
    .filter(({ at }) => at >= now)
    .sort((a, b) => a.at - b.at)[0]?.item
}

export default function DashboardPage() {
  const { state, currentUser } = useAppStore()
  if (!currentUser) return null
  const nextClass = upcoming(state.classes.filter(item => item.status !== 'cancelled'), item => `${item.date}T${item.startsAt}`)
  const publishedNotices = state.notices.filter((item) => !item.status || item.status === 'published')
  const unreadNotices = publishedNotices.filter((item) => !item.read)
  const priorityNotice = publishedNotices.find((item) => item.requiresAck && !item.acknowledged) ?? unreadNotices[0] ?? publishedNotices[0]
  const nextEvent = upcoming(state.events.filter(item => item.status === 'published'), item => `${item.date}T${item.time}`)
  const latestAlbum = state.albums.find(album => !album.status || album.status === 'published')
  const shortcuts = [
    { to: '/app/members', label: '원우 찾기', icon: Search },
    { to: '/app/notices', label: '공지', icon: Megaphone },
    { to: '/app/classes', label: '수업 일정', icon: BookOpen },
    { to: '/app/gallery', label: '사진 앨범', icon: Image },
  ]

  return (
    <div className="page dashboard-page">
      <header className="dashboard-greeting">
        <p>개인정보·데이터전략 최고위과정{currentUser.isStaff && ' · 교직원'}</p>
        <h1>{currentUser.name}{currentUser.isStaff ? ' 선생님' : ' 원우님'},<br />반갑습니다.</h1>
      </header>

      <section className="dashboard-shortcuts" aria-label="빠른 메뉴">
        {shortcuts.map(({ to, label, icon: Icon }) => <Link key={to} to={to}><Icon aria-hidden="true" /><span>{label}</span></Link>)}
      </section>

      {priorityNotice && <section className="card dashboard-section dashboard-notice">
        <SectionHeader title={priorityNotice.requiresAck && !priorityNotice.acknowledged ? '확인할 공지' : '최근 공지'} action={<Link to="/app/notices">전체보기 <ChevronRight /></Link>} />
        <Link to={`/app/notices/${priorityNotice.id}`}>
          <span className="dashboard-icon"><Megaphone /></span>
          <div><span>{priorityNotice.category}{priorityNotice.requiresAck && !priorityNotice.acknowledged ? ' · 확인 필요' : ''}</span><strong>{priorityNotice.title}</strong><small>{format(parseISO(priorityNotice.publishedAt), 'M월 d일')}</small></div>
          <ChevronRight />
        </Link>
      </section>}

      <section className="card next-class-card dashboard-section">
        <SectionHeader title="다음 수업" action={<Link to="/app/classes">전체보기 <ChevronRight /></Link>} />
        {nextClass ? <Link to={`/app/classes/${nextClass.id}`} className="class-highlight">
          <div className="date-tile"><strong>{format(parseISO(nextClass.date), 'dd')}</strong><span>{format(parseISO(nextClass.date), 'M월')}</span></div>
          <div className="class-highlight-main"><h3>{nextClass.title}</h3><p><Clock3 />{nextClass.startsAt} – {nextClass.endsAt}</p><p><MapPin />{nextClass.place}</p></div>
          <ChevronRight className="row-arrow" />
        </Link> : <EmptyState icon={BookOpen} title="예정된 수업이 없습니다" description="새 일정이 등록되면 알려드릴게요." />}
      </section>

      {nextEvent && <section className="card dashboard-section dashboard-event">
        <SectionHeader title="다가오는 행사" action={<Link to="/app/events">전체보기 <ChevronRight /></Link>} />
        <Link to={`/app/events/${nextEvent.id}`}>
          <span className="dashboard-icon"><CalendarDays /></span>
          <div><span>{nextEvent.category}</span><strong>{nextEvent.title}</strong><small>{eventDateTime(nextEvent.date,nextEvent.time)} · {nextEvent.place}</small></div>
          <span className="event-people"><Users />{nextEvent.attendees}</span>
        </Link>
      </section>}

      {latestAlbum && <section className="card dashboard-section dashboard-album">
        <SectionHeader title="최근 사진" action={<Link to="/app/gallery">전체보기 <ChevronRight /></Link>} />
        <Link to={`/app/gallery?album=${encodeURIComponent(latestAlbum.id)}`}>
          <span className="dashboard-icon"><Image aria-hidden="true" /></span>
          <div><strong>{latestAlbum.title}</strong><small>사진 {latestAlbum.count}장</small></div>
          <ChevronRight />
        </Link>
      </section>}
      <DevicePushSettings key={currentUser.id} onboarding />
    </div>
  )
}
