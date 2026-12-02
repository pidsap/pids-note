import { AudienceSelect } from '../components/AudienceSelect'
import { ArrowLeft, CalendarDays, CalendarPlus, Check, ChevronRight, Clock3, Download, ExternalLink, MapPin, Plus, Search, UserCheck, Users, X } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { eventDateTime } from '../lib/eventDate'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { EmptyState, Modal, PageHeader, StatusBadge } from '../components/UI'
import type { CommunityEvent } from '../types'

const tabs = ['예정 행사', '종료 행사'] as const

function participationActionLabel(participation?: CommunityEvent['participation']) {
  if (participation === 'pending_review') return '승인 대기 · 취소'
  if (participation === 'confirmed') return '참석 확정 · 취소'
  if (participation === 'waitlisted') return '대기 명단 · 취소'
  if (participation === 'rejected') return '다시 참석 신청'
  return '참석 신청'
}

function ParticipationButton({ event }: { event: CommunityEvent }) {
  const { toggleEventJoin } = useAppStore()
  const [action, setAction] = useState<'join' | 'cancel' | null>(null)
  const selected = ['pending_review', 'confirmed', 'waitlisted'].includes(event.participation ?? '')
  const state = action === 'join' ? 'pending_review' : event.participation
  const Icon = state === 'pending_review' || state === 'waitlisted' ? Clock3 : state === 'confirmed' ? Check : null
  async function toggle() {
    if (action) return
    setAction(selected ? 'cancel' : 'join')
    try { await toggleEventJoin(event.id) } finally { setAction(null) }
  }
  return <button className="primary-button participation-button" data-participation={state}
    aria-pressed={selected} aria-busy={Boolean(action)} disabled={Boolean(action)} onClick={toggle}>
    {Icon && <Icon aria-hidden="true" />}
    {action === 'join' ? '신청 중…' : action === 'cancel' ? '취소 중…' : participationActionLabel(event.participation)}
  </button>
}

export default function EventsPage({ management = false }: { management?: boolean }) {
  const { state, currentUser, session, submitEvent, error, clearError } = useAppStore()
  const [params] = useSearchParams()
  const family = params.get('category') === 'family'
  const [tab, setTab] = useState<(typeof tabs)[number]>('예정 행사')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const filtered = useMemo(() => state.events.filter((event) => {
    const statusMatch = tab === '예정 행사' ? event.status === 'published' : ['archived', 'rejected'].includes(event.status)
    return statusMatch && (!family || event.category === '경조사') && `${event.title} ${event.host} ${event.place}`.toLowerCase().includes(query.toLowerCase())
  }), [state.events, tab, query, family])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (saving) return
    setSaving(true)
    try {
      const ok = await submitEvent({
        title: String(form.get('title')), host: String(form.get('host')), date: String(form.get('date')), time: String(form.get('time')),
        place: String(form.get('place')), description: String(form.get('description')), category: String(form.get('category')) as CommunityEvent['category'], capacity: Number(form.get('capacity')) || undefined,
        target: String(form.get('target')), externalUrl: String(form.get('externalUrl')) || undefined,
      })
      if (ok) {
        setOpen(false)
        setTab('예정 행사')
      }
    } finally { setSaving(false) }
  }

  return (
    <div className={management ? 'admin-events' : 'page'}>
      <PageHeader eyebrow={management ? undefined : "COMMUNITY NEWS"} title={management ? '행사·경조사' : family ? '경조사' : '원우 소식'} actions={<button className="primary-button" onClick={() => { clearError(); setOpen(true) }}><Plus />소식 올리기</button>} />
      <div className="toolbar card event-toolbar"><div className="filter-tabs">{tabs.map((item) => <button key={item} aria-pressed={tab === item} onClick={() => setTab(item)} className={tab === item ? 'active' : ''}>{item}</button>)}</div><label className="search-field"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="행사 검색" aria-label="행사 검색" /></label></div>
      <div className="events-grid">{filtered.map((event) => <article key={event.id} className="event-card card"><header><span className={`event-category event-${event.category}`}>{event.category}</span><StatusBadge status={event.status} /></header><Link to={management ? '?' + new URLSearchParams([...params, ['event', event.id]]) : `/app/events/${event.id}`} className="event-title-link"><h2>{event.title}</h2><ChevronRight /></Link><p className="event-host">주최 · {event.host}</p><div className="event-card-meta"><span><Clock3 /><time dateTime={event.date + 'T' + event.time + ':00+09:00'}>{eventDateTime(event.date,event.time)}</time></span><span><MapPin />{event.place}</span></div><p className="event-description">{event.description.length > 100 ? event.description.slice(0, 100) + '…' : event.description}</p><footer><span><Users />{event.attendees}{event.capacity ? ` / ${event.capacity}명` : '명'}</span>{event.status === 'published' && <ParticipationButton event={event} />}</footer></article>)}</div>
      {filtered.length === 0 && <div className="card empty-events"><CalendarPlus /><h2>표시할 행사가 없습니다</h2><p>새로운 행사를 등록해 원우들에게 알려보세요.</p></div>}
      {open && <Modal title="원우 소식 등록" onClose={() => { if (!saving) setOpen(false) }} wide><form className="form-grid" onSubmit={handleSubmit}>{error && <p className="span-2" role="alert">{error}</p>}<label className="span-2">제목<input required name="title" maxLength={160} placeholder="행사나 경조사 제목" /></label><label>주최자·작성자<input required name="host" maxLength={100} defaultValue={currentUser?.name} /></label><label>소식 유형<select name="category" defaultValue={family ? '경조사' : '네트워킹'}><option>네트워킹</option><option>세미나</option><option>문화</option><option>경조사</option></select></label><label>날짜<input required name="date" type="date" /></label><label>시간<input required name="time" type="time" /></label><label className="span-2">장소<input required name="place" maxLength={200} placeholder="장소" /></label><label>정원<input name="capacity" type="number" min="1" max="10000" placeholder="선택" /></label>{session?.role === 'super_admin' ? <AudienceSelect /> : <label>공개 대상<select name="target">{currentUser?.cohort && <option>현재 기수</option>}<option>전체 원우</option></select></label>}<label className="span-2">외부 링크<input name="externalUrl" type="url" pattern="https://.+" title="https://로 시작하는 주소를 입력해 주세요." maxLength={500} placeholder="https:// (선택)" /></label><label className="span-2">내용<textarea required name="description" maxLength={4000} rows={5} /></label><div className="form-actions span-2"><button type="button" className="subtle-button" disabled={saving} onClick={() => setOpen(false)}>취소</button><button className="primary-button" type="submit" disabled={saving}>{saving ? '게시 중…' : '게시'}</button></div></form></Modal>}
    </div>
  )
}

export function EventDetailPage({ managedId, onBack }: { managedId?: string; onBack?: () => void }) {
  const route = useParams()
  const eventId = managedId ?? route.eventId
  const navigate = useNavigate()
  const { state, currentUser, reviewEventParticipation } = useAppStore()
  const event = state.events.find((item) => item.id === eventId)
  if (!event) return <div className="page">{onBack && <button className="back-button" onClick={onBack}><ArrowLeft />행사 목록</button>}<EmptyState icon={CalendarDays} title="행사를 찾을 수 없습니다" description="종료되었거나 접근할 수 없는 행사입니다." /></div>
  const isCreator = event.createdBy === currentUser?.id
  const participationRequests = state.eventParticipationRequests
    .filter((item) => item.eventId === event.id && item.status !== 'cancelled')
    .sort((a, b) => {
      if (a.status === 'pending_review' && b.status !== 'pending_review') return -1
      if (a.status !== 'pending_review' && b.status === 'pending_review') return 1
      return a.requestedAt.localeCompare(b.requestedAt)
    })
  const pendingCount = participationRequests.filter((item) => item.status === 'pending_review').length
  const downloadCalendar = () => {
    const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/\r\n|[\r\n]/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
    const start = new Date(`${event.date}T${event.time}:00+09:00`).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Korea University//Executive Community//KO', 'BEGIN:VEVENT', `UID:${event.id}@ku-community.local`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`, `DTSTART:${start}`, `SUMMARY:${escape(event.title)}`, `LOCATION:${escape(event.place)}`, `DESCRIPTION:${escape(event.description)}`, 'END:VEVENT', 'END:VCALENDAR']
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }))
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${event.title}.ics`; document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url)
  }
  return <div className="page detail-page event-detail-page">
    <button className="back-button" onClick={onBack ?? (() => navigate('/app/events'))}><ArrowLeft />{managedId ? '행사 목록' : '원우 행사'}</button>
    <article className="card event-detail-card">
      <header><div><span className={`event-category event-${event.category}`}>{event.category}</span><StatusBadge status={event.status} /></div><h1>{event.title}</h1><p>주최 · {event.host} · {event.target ?? '대상 원우'}</p></header>
      <div className="event-detail-date"><span><CalendarDays /></span><div><strong>{eventDateTime(event.date,event.time)}</strong><p>{event.place}</p></div></div>
      <section><h2>행사 안내</h2><p>{event.description}</p><div className="event-detail-links"><button className="subtle-button" onClick={downloadCalendar}><Download />캘린더에 추가</button>{event.externalUrl && /^https?:\/\//i.test(event.externalUrl) && <a className="event-external-link" href={event.externalUrl} target="_blank" rel="noreferrer">외부 안내·신청 열기 <ExternalLink /></a>}</div></section>
      <div className="event-detail-participation">
        <div><Users /><span>참석 확정</span><strong>{event.attendees}{event.capacity ? ` / ${event.capacity}명` : '명'}</strong></div>
        {event.participation === 'pending_review' && <p>행사 작성자가 신청을 확인하고 있습니다.</p>}
        {event.participation === 'waitlisted' && <p>정원이 차 대기 명단에 등록되어 있습니다.</p>}
        {event.participation === 'rejected' && <p>이번 신청은 반려되었습니다. 필요하면 다시 신청할 수 있습니다.</p>}
        {event.status === 'published' && <ParticipationButton event={event} />}
      </div>
      {isCreator && <section className="event-request-manager" aria-label="참석 신청 관리">
        <header><div><UserCheck /><h2>참석 신청</h2></div>{pendingCount > 0 && <span>{pendingCount}명 대기</span>}</header>
        {participationRequests.length === 0
          ? <p className="event-request-empty">아직 신청자가 없습니다.</p>
          : <div className="event-request-list">{participationRequests.map((request) => {
            const member = state.members.find((item) => item.id === request.userId)
            return <article key={request.userId} className="event-request-row">
              <div><strong>{request.attendeeName ?? member?.name ?? '원우'}</strong><p>{member ? `${member.cohort} · ${member.company}` : request.attendeeCohort || '회원 정보 없음'}</p><StatusBadge status={request.status} /></div>
              {request.status === 'pending_review' && <div className="event-request-actions">
                <button className="approve-request" onClick={() => void reviewEventParticipation(event.id, request.userId, true)} aria-label={`${request.attendeeName ?? member?.name ?? '신청자'} 참석 승인`}><Check />승인</button>
                <button className="reject-request" onClick={() => void reviewEventParticipation(event.id, request.userId, false)} aria-label={`${request.attendeeName ?? member?.name ?? '신청자'} 참석 반려`}><X />반려</button>
              </div>}
            </article>
          })}</div>}
      </section>}
    </article>
  </div>
}
