import { audienceLabel, staffLabel } from '../lib/staffLabels'
import { AttachmentDownload } from '../components/AttachmentDownload'
import { ArrowLeft, Check, FileText, Filter, Megaphone, Paperclip, Plus, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useAppStore } from '../store/AppStore'
import { EmptyState, PageHeader } from '../components/UI'

const categories = ['전체', '긴급', '학사', '행사', '일반'] as const

function NoticeAck({ id, acknowledged }: { id: string; acknowledged?: boolean }) {
  const { acknowledgeNotice } = useAppStore()
  const [busy, setBusy] = useState(false)
  if (acknowledged) return <span className="ack-label done"><Check aria-hidden="true" />확인 완료</span>
  return <button className="subtle-button notice-ack" disabled={busy} onClick={async () => {
    setBusy(true)
    try { await acknowledgeNotice(id) } finally { setBusy(false) }
  }}>{busy ? '처리 중…' : '확인했습니다'}</button>
}

export default function NoticesPage() {
  const { state, session } = useAppStore()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<(typeof categories)[number]>('전체')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const filtered = useMemo(() => state.notices.filter((notice) => {
    const matchQuery = `${notice.title} ${notice.body}`.toLowerCase().includes(query.toLowerCase())
    return (!notice.status || notice.status === 'published') && matchQuery && (category === '전체' || notice.category === category) && (!unreadOnly || (notice.requiresAck ? !notice.acknowledged : !notice.read))
  }), [state.notices, query, category, unreadOnly])

  return (
    <div className="page notices-page">
      <PageHeader eyebrow="INFORMATION" title="공지사항" actions={session?.role === 'super_admin' && <Link className="primary-button" to="/admin?write=1"><Plus />공지 작성</Link>} />
      <div className="toolbar card">
        <label className="search-field"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="제목이나 내용으로 검색" aria-label="공지 검색" /></label>
        <div className="filter-tabs" role="group" aria-label="공지 분류">{categories.map((item) => <button key={item} aria-pressed={category === item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div>
        <button aria-pressed={unreadOnly} className={`filter-button ${unreadOnly ? 'active' : ''}`} onClick={() => setUnreadOnly((value) => !value)}><Filter />미확인만</button>
      </div>
      <div className="notice-list card">
        {filtered.length === 0 ? <EmptyState icon={Megaphone} title="해당 공지가 없습니다" description="검색어나 필터를 변경해 보세요." /> : filtered.map((notice) => (
          <article key={notice.id} className={`notice-row ${!notice.read ? 'unread' : ''} ${notice.isPinned ? 'pinned' : ''}`}>
            <span className={`notice-category category-${notice.category}`}>{notice.isPinned ? <Megaphone /> : null}{notice.category}</span>
            <div className="notice-row-main"><div className="notice-title"><h2><Link to={`/app/notices/${notice.id}`}>{notice.title}</Link></h2>{notice.requiresAck && <NoticeAck id={notice.id} acknowledged={notice.acknowledged} />}</div><p>{notice.body}</p><small>{staffLabel(notice.author)} · {format(parseISO(notice.publishedAt), 'yyyy.MM.dd HH:mm')}</small></div>
            <div className="notice-row-meta">{notice.attachment && <Paperclip aria-label="첨부파일 있음" />}{!notice.read && <i />}</div>
          </article>
        ))}
      </div>
      <p className="list-count">총 {filtered.length}개의 공지</p>
    </div>
  )
}

export function NoticeDetailPage() {
  const { noticeId } = useParams()
  const navigate = useNavigate()
  const { state, openNotice } = useAppStore()
  const notice = state.notices.find((item) => item.id === noticeId)
  useEffect(() => { if (noticeId) openNotice(noticeId) }, [noticeId])

  if (!notice) return <div className="page"><EmptyState icon={Megaphone} title="공지를 찾을 수 없습니다" description="삭제되었거나 접근 권한이 없는 공지입니다." /></div>

  return (
    <div className="page detail-page">
      <button className="back-button" onClick={() => navigate('/app/notices')}><ArrowLeft />공지 목록</button>
      <article className="detail-card card">
        <header className="detail-header"><div className="detail-labels"><span className={`notice-category category-${notice.category}`}>{notice.category}</span>{notice.isPinned && <span className="chip">상단 고정</span>}{notice.requiresAck && <span className="chip chip-crimson">필수 확인</span>}</div><div className="notice-title"><h1>{notice.title}</h1>{notice.requiresAck && <NoticeAck id={notice.id} acknowledged={notice.acknowledged} />}</div><p>{staffLabel(notice.author)} <span>·</span> {format(parseISO(notice.publishedAt), 'yyyy년 M월 d일 EEEE HH:mm', { locale: ko })} <span>·</span> {audienceLabel(notice.target)}</p></header>
        <div className="detail-body">{notice.body.split('\n').map((line, index) => <p key={index}>{line}</p>)}</div>
        {notice.attachment && <div className="attachment-box"><span><FileText /></span><div><strong>{notice.attachment}</strong><small>{notice.attachmentMimeType ?? 'PDF'}{notice.attachmentSizeBytes ? ` · ${(notice.attachmentSizeBytes / 1024 / 1024).toFixed(1)} MB` : ''}</small></div><AttachmentDownload fileId={notice.attachmentFileId} filename={notice.attachment} /></div>}
      </article>
      <div className="detail-footer"><Link to="/app/notices" className="subtle-button"><ArrowLeft />목록으로</Link></div>
    </div>
  )
}
