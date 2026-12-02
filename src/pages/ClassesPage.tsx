import { AttachmentDownload } from '../components/AttachmentDownload'
import {ClassCalendar} from '../components/ClassCalendar'
import {ContentEditor} from '../components/ContentEditor'
import { ArrowLeft, BookOpen, CalendarDays, ChevronRight, Clock3, FileText, List, MapPin, UserRound } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useAppStore } from '../store/AppStore'
import { EmptyState, PageHeader, StatusBadge } from '../components/UI'

export default function ClassesPage() {
  const { state,mode } = useAppStore()
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'calendar' ? 'calendar' : 'list'
  const setView = (next: 'list' | 'calendar') => setParams(next === 'calendar'
    ? {view: next, month: (state.classes[0]?.date ?? format(new Date(),'yyyy-MM-dd')).slice(0,7)} : {}, {replace:true})
  return (
    <div className="page classes-page">
      <PageHeader eyebrow="ACADEMIC" title="수업 일정" actions={mode==='server' && <ContentEditor kind="class" />} />
      <div className="view-toggle segmented-control"><button aria-pressed={view === 'list'} className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}><List />목록</button><button aria-pressed={view === 'calendar'} className={view === 'calendar' ? 'active' : ''} onClick={() => setView('calendar')}><CalendarDays />달력</button></div>
      {view === 'list' && state.classes.length === 0 && <div className="card"><EmptyState icon={CalendarDays} title="공개된 수업이 없습니다" description="전체 기수와 내 기수에 공개된 수업이 여기에 표시됩니다." /></div>}
      {view === 'list' ? <div className="class-list">{state.classes.map((session) => (
        <Link key={session.id} to={`/app/classes/${session.id}`} className="class-row card">
          <time className="class-list-date" dateTime={session.date}>
            {format(parseISO(session.date), 'yyyy년 M월 d일 EEEE', { locale: ko })}
          </time>
          <div className="class-row-main"><div><StatusBadge status={session.status} /><span className="session-number">{session.cohort === '전체' ? '전체 기수' : session.cohort}</span></div><h2>{session.title}</h2><div className="class-meta"><span><Clock3 />{session.startsAt} – {session.endsAt}</span><span><MapPin />{session.place}</span>{session.instructor && <span><UserRound />{session.instructor}</span>}</div></div>
          <div className="class-row-side">{session.material && <span className="material-available"><FileText />자료 {1}개</span>}<ChevronRight /></div>
        </Link>
      ))}</div> : <ClassCalendar />}
    </div>
  )
}

export function ClassDetailPage() {
  const { classId } = useParams()
  const navigate = useNavigate()
  const { state: navigation } = useLocation()
  const back = typeof navigation?.fromCalendar === 'string' ? '/app/classes?' + navigation.fromCalendar : '/app/classes'
  const { state, currentUser } = useAppStore()
  const session = state.classes.find((item) => item.id === classId)
  if (!session) return <div className="page"><EmptyState icon={BookOpen} title="수업을 찾을 수 없습니다" description="삭제되었거나 접근할 수 없는 일정입니다." /></div>
  return (
    <div className="page detail-page">
      <div className="detail-toolbar">
        <button className="back-button" onClick={() => navigate(back, {replace:true})}><ArrowLeft />수업 일정</button>
        <ContentEditor kind="class" existing={session} />
      </div>
      <article className="detail-card card class-detail">
        <header className="detail-header"><div className="detail-labels"><StatusBadge status={session.status} /><span className="chip">{session.cohort === '전체' ? '전체 기수' : session.cohort ?? currentUser?.cohort}</span></div><h1>{session.title}</h1><p>{format(parseISO(session.date), 'yyyy년 M월 d일 EEEE', { locale: ko })}</p></header>
        <dl className="class-facts">
          <div>
            <dt><Clock3 aria-hidden="true" />수업 시간</dt>
            <dd><time>{session.startsAt}</time> – <time>{session.endsAt}</time></dd>
          </div>
          <div>
            <dt><MapPin aria-hidden="true" />강의실</dt>
            <dd>{session.place}</dd>
          </div>
          <div>
            <dt><UserRound aria-hidden="true" />담당 강사</dt>
            <dd>{session.instructor || '미등록'}</dd>
          </div>
        </dl>
        {session.status === 'changed' && <div className="change-alert"><CalendarDays /><div><strong>수업 일정이 변경되었습니다</strong><p>수업 시간과 강의실을 확인해 주세요.</p></div></div>}
        <section className="detail-section"><h2>수업 소개</h2><p>{session.description}</p></section>
        <section className="detail-section"><h2>수업 자료</h2>{session.material ? <div className="attachment-box"><span><FileText /></span><div><strong>{session.material.name}</strong><small>{session.material.type} · {session.material.size}</small></div><AttachmentDownload fileId={session.material.fileId} filename={session.material.name} /></div> : <p className="muted-box">등록된 수업 자료가 없습니다.</p>}</section>
      </article>
    </div>
  )
}
