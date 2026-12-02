import { AlbumUpload } from '../components/AlbumUpload'
import EventsPage, { EventDetailPage } from './EventsPage'
import { ContentEditor } from '../components/ContentEditor'
import { staffLabel, audienceLabel } from '../lib/staffLabels'
import { AudienceSelect } from '../components/AudienceSelect'
import { api } from '../lib/api'
import {useDirectory} from '../lib/useDirectory'
import { CheckCircle2, Megaphone, Pencil, Plus, Search, UserCheck, UserRound, UserX, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { Avatar, Modal, PageHeader, StatusBadge } from '../components/UI'
import type { Album, ClassSession, Member, Notice } from '../types'

const adminTabs = [
  ['notices', '공지'], ['classes', '수업·일정 관리'], ['albums', '사진앨범 관리'], ['events', '행사·경조사 관리'], ['members', '회원·권한 관리'],
] as const
type AdminTab = typeof adminTabs[number][0]
type DeleteTarget = { kind: 'notice'; item: Notice } | { kind: 'class'; item: ClassSession } | { kind: 'album'; item: Album }
const contentLabels = {notice: '공지', class: '수업', album: '앨범'}

export default function AdminPage() {
  const { state, mode, currentUser, error, clearError, saveNotice, deleteContent, grantAdmin, approveMember, suspendMember, withdrawMember } = useAppStore()
  const [staffUrl, setStaffUrl] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = adminTabs.find(([key]) => key === searchParams.get('tab'))?.[0] ?? 'notices'
  const setTab = (next: AdminTab) => {
    if (next !== tab) setSearchParams(next === 'notices' ? {} : {tab: next})
  }
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteFailed, setDeleteFailed] = useState(false)
  const pageParam = searchParams.get('page') ?? ''
  const contentPage = /^[1-9]\d{0,5}$/.test(pageParam) ? Number(pageParam) : 1
  const changeContentPage = (number: number) => setSearchParams({
    ...(tab !== 'notices' ? {tab} : {}), ...(number > 1 ? {page: String(number)} : {}),
  })
  const eventId = tab === 'events' ? searchParams.get('event') : null
  const showContentPager = !eventId && mode === 'server' && tab !== 'members' && (contentPage > 1 || state.managementHasNext)
  const currentCount = tab === 'notices' ? state.notices.length : tab === 'classes' ? state.classes.length : state.albums.length
  const [statusFilter, setStatusFilter] = useState('')
  const [memberQuery, setMemberQuery] = useState('')
  const [noticeOpen, setNoticeOpen] = useState(false)
  const [editingNotice, setEditingNotice] = useState<Notice | null>(null)
  const [withdrawingMember, setWithdrawingMember] = useState<Member | null>(null)
  const [grantTarget, setGrantTarget] = useState<Member | null>(null)
  const [savingNotice, setSavingNotice] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [granting, setGranting] = useState(false)
  const [message, setMessage] = useState('')
  const [page,setPage]=useState(0)
  const remote=useDirectory(mode==='server' && tab==='members',memberQuery,page,state,undefined,true,statusFilter)
  const list=mode==='server'?remote.rows:state.members
  const members = mode === 'server' ? list : list.filter(member =>
    (!statusFilter || member.status === statusFilter) &&
    `${member.name} ${member.cohort} ${member.company}`.toLowerCase().includes(memberQuery.toLowerCase()))

  useEffect(() => {
    setDeleteTarget(null)
    setNoticeOpen(false)
    setGrantTarget(null)
    setWithdrawingMember(null)
    setMessage('')
  }, [tab])

  function askDelete(target: DeleteTarget) {
    clearError()
    setMessage('')
    setDeleteFailed(false)
    setDeleteTarget(target)
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    setDeleteFailed(false)
    const label = contentLabels[deleteTarget.kind]
    try {
      if (await deleteContent(deleteTarget.kind, deleteTarget.item.id)) {
        setDeleteTarget(null)
        setMessage(label + ' 삭제를 완료했습니다.')
        if (currentCount === 1 && contentPage > 1) changeContentPage(contentPage - 1)
      } else setDeleteFailed(true)
    } catch {
      setDeleteFailed(true)
    } finally {
      setDeleting(false)
    }
  }

  function deleteButton(target: DeleteTarget) {
    return <button type="button" className="row-action-button danger" onClick={() => askDelete(target)}>
      <Trash2 aria-hidden="true" />삭제
    </button>
  }

  useEffect(() => {
    if (searchParams.get('write') !== '1') return
    clearError()
    setEditingNotice(null)
    setMessage('')
    setNoticeOpen(true)
    setSearchParams({}, { replace: true })
  }, [searchParams, setSearchParams])

  const closeEditor = () => {
    setMessage('')
    setNoticeOpen(false)
    setEditingNotice(null)
  }

  const openNewNotice = () => {
    clearError()
    setEditingNotice(null)
    setMessage('')
    setNoticeOpen(true)
  }

  const openNoticeEdit = (notice: Notice) => {
    clearError()
    setEditingNotice(notice)
    setMessage('')
    setNoticeOpen(true)
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const status = String(form.get('status')) as NonNullable<Notice['status']>
    const scheduledAt = String(form.get('scheduledAt'))
    if (status === 'scheduled' && !scheduledAt) {
      setMessage('예약 게시 시각을 입력해 주세요.')
      return
    }
    if (savingNotice) return
    setSavingNotice(true)
    const saved = await saveNotice({
      title: String(form.get('title')),
      body: String(form.get('body')),
      category: String(form.get('category')) as Notice['category'],
      author: editingNotice?.author ?? currentUser?.name ?? '교직원',
      publishedAt: status === 'scheduled'
        ? new Date(scheduledAt).toISOString()
        : status === 'published'
          ? new Date().toISOString()
          : editingNotice?.publishedAt ?? new Date().toISOString(),
      isPinned: form.get('pinned') === 'on',
      requiresAck: form.get('ack') === 'on',
      target: String(form.get('target')),
      attachment: editingNotice?.attachment,
      attachmentFileId: editingNotice?.attachmentFileId,
      attachmentMimeType: editingNotice?.attachmentMimeType,
      attachmentSizeBytes: editingNotice?.attachmentSizeBytes,
      status,
    }, editingNotice?.id).finally(() => setSavingNotice(false))
    if (!saved) return
    closeEditor()
    setMessage(editingNotice ? '공지 변경사항을 저장했습니다.' : '공지를 저장했습니다.')
  }

  return (
    <div className="page admin-page simple-admin-page">
      <PageHeader
        title="교직원 메뉴"
      />
      <div className="segmented-control admin-main-switch" role="tablist" aria-label="관리 메뉴">
        {adminTabs.map(([key,label], index) => <button key={key} id={'admin-tab-' + key}
          role="tab" aria-selected={tab === key} aria-controls="admin-tab-panel" tabIndex={tab === key ? 0 : -1}
          className={tab === key ? 'active' : ''} onClick={() => setTab(key)}
          onKeyDown={event => {
            const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
            if (!offset && event.key !== 'Home' && event.key !== 'End') return
            event.preventDefault()
            const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? adminTabs.length - 1 : (index + offset + adminTabs.length) % adminTabs.length
            const next = adminTabs[nextIndex][0]
            document.getElementById('admin-tab-' + next)?.focus()
            setTab(next)
          }}>{label}</button>)}
      </div>
      <div id="admin-tab-panel" role="tabpanel" aria-labelledby={'admin-tab-' + tab}>
      {message && !noticeOpen && <p className="admin-message" role="status">{message}</p>}
      {tab === 'notices' && <section className="card management-panel notice-only-admin">
        <header className="management-heading"><div><h2>공지</h2><p>{showContentPager && '현재 페이지 '}{state.notices.length}개</p></div><button className="primary-button" onClick={openNewNotice}><Plus />공지 작성</button></header>
        <div className="management-list">{state.notices.map((notice) => (
          <article className="management-item notice-management-item" key={notice.id}>
            <div className="management-item-heading"><span className={`notice-category category-${notice.category}`}>{notice.category}</span><StatusBadge status={notice.status ?? 'published'} /></div>
            <strong className="management-item-title">{notice.title}</strong>
            <p className="management-item-meta">{staffLabel(notice.author)} · {audienceLabel(notice.target)}</p>
            <footer>
              <span className={notice.requiresAck ? 'notice-ack-count' : 'notice-no-ack'}>{notice.requiresAck ? <><CheckCircle2 />확인 {notice.acknowledgedCount ?? 0}/{notice.acknowledgementTargetCount ?? 0}명</> : '확인 요청 없음'}</span>
              <div className="content-row-actions">
                <button className="row-action-button" onClick={() => openNoticeEdit(notice)}><Pencil aria-hidden="true" />수정</button>
                {deleteButton({kind:'notice', item:notice})}
              </div>
            </footer>
          </article>
        ))}</div>
        {state.notices.length === 0 && <p className="content-management-empty">등록된 공지가 없습니다.</p>}
      </section>}

      {(tab === 'classes' || tab === 'albums') && <section className="card management-panel notice-only-admin">
        <header className="management-heading">
          <div><h2>{tab === 'classes' ? '수업' : '앨범'}</h2><p>{showContentPager && '현재 페이지 '}{currentCount}개</p></div>
          <div className="content-row-actions">
          {tab === 'albums' && state.albums.some(album => !album.status || album.status === 'published') && <AlbumUpload albums={state.albums.filter(album => !album.status || album.status === 'published')} />}
          <ContentEditor key={tab} kind={tab === 'classes' ? 'class' : 'album'} />
          </div>
        </header>
        <div className="management-list">
          {tab === 'classes' ? state.classes.map(course =>
            <article key={course.id} className="management-item">
              <strong className="management-item-title">{course.title}</strong>
              <p className="management-item-meta">{course.date} · {course.startsAt}–{course.endsAt}
                {course.cohort && <> · {audienceLabel(course.cohort)}</>}</p>
              <div className="content-row-actions">
                <ContentEditor kind="class" existing={course} rowAction onSaved={() => setMessage('수업 변경사항을 저장했습니다.')} />
                {deleteButton({kind:'class',item:course})}
              </div>
            </article>) : state.albums.map(album =>
            <article key={album.id} className="management-item">
              <strong className="management-item-title">{album.title}</strong>
              <p className="management-item-meta">사진 {album.count}장</p>
              <div className="content-row-actions">
                <ContentEditor kind="album" existing={album} rowAction onSaved={() => setMessage('앨범 변경사항을 저장했습니다.')} />
                {deleteButton({kind:'album',item:album})}
              </div>
            </article>)}
        </div>
        {(tab === 'classes' ? state.classes : state.albums).length === 0 && <p className="content-management-empty">
          {tab === 'classes' ? '등록된 수업이 없습니다.' : '등록된 앨범이 없습니다.'}
        </p>}
      </section>}

      {tab === 'events' && (eventId
        ? <EventDetailPage managedId={eventId} onBack={() => changeContentPage(contentPage)} />
        : <EventsPage management />)}

      {showContentPager && <nav className="results-pager" aria-label="콘텐츠 목록 페이지">
        <button className="subtle-button" disabled={contentPage === 1} onClick={() => changeContentPage(contentPage - 1)}>이전</button>
        <span>{contentPage}페이지</span>
        <button className="subtle-button" disabled={!state.managementHasNext} onClick={() => changeContentPage(contentPage + 1)}>다음</button>
      </nav>}

      {tab === 'members' && <>
         {(remote.error || error) && <p role="alert">{remote.error || error}</p>}
        <div className="card management-search"><label className="search-field"><Search /><input value={memberQuery} onChange={(event) => {setPage(0);setMemberQuery(event.target.value)}} placeholder="이름·기수·회사 검색" aria-label="회원 검색" /></label>
          <label className="select-field"><select aria-label="회원 상태" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(0) }}>
            <option value="">전체 상태</option><option value="active">활성</option><option value="alumni">수료</option><option value="pending">기존 승인 대기</option><option value="suspended">정지</option><option value="withdrawn">탈퇴</option>
          </select></label>
        </div>
        <section className="card management-panel member-admin-section">
          <header className="management-heading"><div><h2>회원 관리</h2><p>{mode === 'server' ? '현재 페이지 ' : ''}{members.length}명</p></div>{mode === 'server' && <div className="staff-link-control"><button className="subtle-button" onClick={async () => {
          try {
            const {url} = await api<{url:string}>('staff-link', {})
            try { await navigator.clipboard.writeText(url); setMessage('교직원 가입 링크를 복사했습니다.') }
            catch { setStaffUrl(url) }
          } catch { setMessage('가입 링크를 불러오지 못했습니다.') }
        }}>교직원 가입 링크 복사</button>{staffUrl && <label>교직원 전용 링크<input readOnly value={staffUrl} onFocus={e=>e.target.select()} /></label>}</div>}</header>
          <div className="management-list">{members.map((member) => (
            <article className="management-item member-management-item" key={member.id}>
              <header><Avatar member={member} size="md" /><div><strong>{member.name}{member.id === currentUser?.id ? ' · 나' : ''}</strong><p>{[member.isStaff && member.role === 'member' && '교직원', member.cohort, member.company].filter(Boolean).join(' · ')}</p></div><StatusBadge status={member.role !== 'member' ? member.role : member.status} /></header>
              {member.role === 'member' && member.status !== 'withdrawn' && <footer className="member-row-actions">
                {['active','alumni'].includes(member.status) && member.id !== currentUser?.id && <button className="row-action-button" onClick={() => { setGrantTarget(member); setMessage('') }}>교직원 권한 부여</button>}
                {member.status === 'pending' && <button className="row-action-button primary" onClick={() => void approveMember(member.id)}><UserCheck />승인</button>}
                {['active', 'alumni'].includes(member.status) && <button className="row-action-button" onClick={() => void suspendMember(member.id, true)}>정지</button>}
                {member.status === 'suspended' && <button className="row-action-button primary" onClick={() => void suspendMember(member.id, false)}>복구</button>}
                {member.id !== currentUser?.id && <button className="row-action-button danger" onClick={() => { clearError(); setWithdrawingMember(member) }} aria-label={`${member.name} 회원 탈퇴`}><UserX />탈퇴</button>}
              </footer>}
            </article>
          ))}</div>
        {remote.loading && <p role="status">회원을 찾고 있습니다…</p>}
        {!remote.loading && !remote.error && members.length === 0 && <div className="member-admin-empty"><UserRound /><p>검색 결과가 없습니다.</p></div>}
          {mode === 'server' && (page > 0 || list.length === 50) && (
            <nav className="results-pager" aria-label="회원 목록 페이지">
              <button className="subtle-button" disabled={!page} onClick={() => setPage(page - 1)}>이전</button>
              <button className="subtle-button" disabled={list.length < 50} onClick={() => setPage(page + 1)}>다음</button>
            </nav>
          )}
      </section>
      </>}

      </div>

      {deleteTarget && <Modal title={contentLabels[deleteTarget.kind] + ' 삭제'} onClose={() => { if (!deleting) setDeleteTarget(null) }}>
        <div className="withdraw-confirm">
          <p><strong>{deleteTarget.item.title}</strong> {contentLabels[deleteTarget.kind]}{deleteTarget.kind === 'notice' ? '를' : '을'} 삭제할까요?</p>
          {deleteTarget.kind === 'album' && <p>현재 사진 {deleteTarget.item.count}장입니다. 앨범 안의 사진도 모두 삭제됩니다.</p>}
          {deleteTarget.kind === 'class' && deleteTarget.item.material && <p>첨부한 수업 자료도 함께 삭제됩니다.</p>}
          {deleteTarget.kind === 'notice' && deleteTarget.item.attachment && <p>첨부한 공지 자료도 함께 삭제됩니다.</p>}
          <p>삭제 후에는 복구할 수 없습니다.</p>
          {deleteFailed && <p role="alert">{error || '삭제하지 못했습니다. 다시 시도해 주세요.'}</p>}
          <div><button className="subtle-button" disabled={deleting} onClick={() => setDeleteTarget(null)}>취소</button>
            <button className="danger-button" disabled={deleting} onClick={confirmDelete}>{deleting ? '삭제 중…' : '삭제하기'}</button></div>
        </div>
      </Modal>}

      {grantTarget && <Modal title="교직원 권한 부여" onClose={() => { if (!granting) setGrantTarget(null) }}>
        <div className="withdraw-confirm">
          <p><strong>{grantTarget.name}</strong> ({grantTarget.cohort}) 회원에게 교직원 권한을 부여할까요?</p>
          <p>교직원은 회원 관리, 공지 작성, 다른 회원에게 교직원 권한 부여를 할 수 있습니다.</p>
          {error && <p role="alert">{error}</p>}
          <div><button className="subtle-button" disabled={granting} onClick={() => setGrantTarget(null)}>취소</button>
            <button className="primary-button" disabled={granting} onClick={async () => {
              setGranting(true)
              try {
                if (await grantAdmin(grantTarget.id)) {
                  setMessage(grantTarget.name + ' 회원에게 교직원 권한을 부여했습니다.')
                  setGrantTarget(null)
                }
              } finally { setGranting(false) }
            }}>권한 부여</button></div>
        </div>
      </Modal>}
      {noticeOpen && <Modal title={editingNotice ? '공지 수정' : '공지 작성'} onClose={() => { if (!savingNotice) closeEditor() }} wide>
        <form className="form-grid" onSubmit={save}>
          {(message || error) && <p className="admin-message span-2" role="alert">{message || error}</p>}
          <label className="span-2">제목<input required name="title" maxLength={160} defaultValue={editingNotice?.title} placeholder="공지 제목" /></label>
          <label>분류<select name="category" defaultValue={editingNotice?.category ?? '일반'}><option>일반</option><option>학사</option><option>행사</option><option>긴급</option></select></label>
          <AudienceSelect initial={editingNotice?.target} staffOption />
          <label>상태<select name="status" defaultValue={editingNotice?.status ?? 'published'}><option value="draft">임시 저장</option><option value="scheduled">예약 게시</option><option value="published">바로 게시</option><option value="archived">보관</option></select></label>
          <label>예약 시각<input name="scheduledAt" type="datetime-local" defaultValue={editingNotice?.status === 'scheduled' ? toLocalInput(editingNotice.publishedAt) : ''} /></label>
          <label className="span-2">내용<textarea required name="body" maxLength={12000} rows={7} defaultValue={editingNotice?.body} placeholder="공지 내용을 입력하세요" /></label>
          <div className="form-checks span-2"><label className="check-label"><input name="pinned" type="checkbox" defaultChecked={editingNotice?.isPinned} />상단에 고정</label><label className="check-label"><input name="ack" type="checkbox" defaultChecked={editingNotice?.requiresAck} />확인 완료 요청</label></div>
          <div className="form-actions span-2"><button type="button" className="subtle-button" onClick={closeEditor} disabled={savingNotice}>취소</button><button className="primary-button" disabled={savingNotice}><Megaphone />{savingNotice ? '저장 중…' : '저장하기'}</button></div>
        </form>
      </Modal>}
      {withdrawingMember && <Modal title="회원 탈퇴" onClose={() => { if (!withdrawing) setWithdrawingMember(null) }}>
        <div className="withdraw-confirm"><p><strong>{withdrawingMember.name}</strong> 회원을 탈퇴 처리할까요?</p><small>탈퇴 후에는 로그인할 수 없습니다.</small>{error && <p role="alert">{error}</p>}<div><button className="subtle-button" disabled={withdrawing} onClick={() => setWithdrawingMember(null)}>취소</button><button className="danger-button" disabled={withdrawing} onClick={async () => {
            setWithdrawing(true)
            try { if (await withdrawMember(withdrawingMember.id)) setWithdrawingMember(null) }
            finally { setWithdrawing(false) }
          }}>{withdrawing ? '처리 중…' : '탈퇴 처리'}</button></div></div>
      </Modal>}
    </div>
  )
}

function toLocalInput(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}
