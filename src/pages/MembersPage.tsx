import {useDirectory} from '../lib/useDirectory'
import { ArrowLeft, BriefcaseBusiness, Building2, Mail, MapPin, Phone, RefreshCw, Search, ShieldCheck, SlidersHorizontal, Tag, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { Avatar, EmptyState, PageHeader, StatusBadge } from '../components/UI'
import type { Member } from '../types'

function isStaffMember(member: Member) {
  return member.isStaff === true || member.role === 'super_admin'
}

export default function MembersPage() {
  const { state,mode } = useAppStore()
  const [query, setQuery] = useState('')
  const [cohort, setCohort] = useState('')
  const [page,setPage]=useState(0)
  const remote=useDirectory(mode==='server',query,page,state,undefined,false,'',cohort)
  const list=mode==='local'?state.members:remote.rows
  const known = state.directoryCohorts ?? state.members.map(member => member.cohort)
  const cohorts = [...new Set(['최고위과정 1기','최고위과정 2기',...known].filter(Boolean))].sort((a,b) => a.localeCompare(b,'ko',{numeric:true}))
  const filtered = useMemo(() => mode === 'server' ? list : list.filter((member) => {
    if (!['active', 'alumni'].includes(member.status)) return false
    const staff = isStaffMember(member)
    const haystack = `${member.name} ${staff ? '교직원' : ''} ${member.company} ${member.position} ${member.tags.join(' ')}`.toLowerCase()
    return haystack.includes(query.toLowerCase()) && (!cohort || staff || member.cohort === cohort)
  }).sort((a,b) => Number(isStaffMember(b)) - Number(isStaffMember(a))), [list, query, cohort, mode])

  return (
    <div className="page members-page">
      <PageHeader eyebrow="MEMBER DIRECTORY" title="원우 명부" actions={mode === 'server' &&
        <button className="subtle-button" onClick={remote.refresh} disabled={remote.refreshing}><RefreshCw aria-hidden="true" />새로고침</button>} />
      <div className="member-search-panel card">
        <label className="search-field large"><Search /><input value={query} onChange={(event) => {setPage(0);setQuery(event.target.value)}} placeholder="이름, 회사, 직책, 관심 분야 검색" aria-label="원우 검색" /></label>
        <label className="select-field"><SlidersHorizontal /><select aria-label="기수" value={cohort} onChange={event => { setCohort(event.target.value); setPage(0) }}>
          <option value="">전체</option>
          <option value="staff">교직원만 보기</option>
          {cohorts.map(item => <option key={item} value={item}>{item.replace(/^최고위과정 /,'')}</option>)}
        </select></label>
      </div>
      {remote.error && <p role="alert">{remote.error}</p>}
      <div className="result-summary" role="status"><p>{remote.loading ? '원우를 찾고 있습니다…' : !remote.error && <>{mode === 'server' && (page > 0 || list.length === 50) ? '현재 페이지 ' : ''}<strong>{filtered.length}</strong>명</>}</p></div>
      {remote.loading || remote.error ? null : filtered.length === 0 ? <div className="card"><EmptyState icon={Users} title="검색 결과가 없습니다" description="검색 조건을 조금 넓혀 보세요." /></div> : <div className="members-grid">{filtered.map((member) => (
        <Link to={`/app/members/${member.id}`} key={member.id} className="member-card card">
          <div className="member-identity">
            <Avatar member={member} size="lg" />
            <div>
              <h2>{member.name}</h2>
              <p className="directory-meta">{[isStaffMember(member) && '교직원', member.cohort, member.company, member.position].filter(Boolean).join(' · ')}</p>
              {member.tags.length > 0 && <p className="directory-tags">{member.tags.slice(0, 3).map(tag => '#' + tag).join(' ')}</p>}
            </div>
            <ArrowLeft className="arrow-forward" aria-hidden="true" />
          </div>
        </Link>
      ))}</div>}
      {mode === 'server' && (page > 0 || list.length === 50) && (
        <nav className="results-pager" aria-label="회원 목록 페이지">
          <button className="subtle-button" disabled={!page} onClick={() => setPage(page - 1)}>이전</button>
          <button className="subtle-button" disabled={list.length < 50} onClick={() => setPage(page + 1)}>다음</button>
        </nav>
      )}
    </div>
  )
}

export function MemberDetailPage() {
  const { memberId } = useParams()
  const navigate = useNavigate()
  const { state, currentUser, session, mode } = useAppStore()
  const remote=useDirectory(mode==='server' && Boolean(memberId),'',0,state,memberId)
  const member = mode==='server'? remote.rows[0] : state.members.find((item) => item.id === memberId)
  if (remote.loading) return <div className="page" role="status">원우 정보를 불러오는 중입니다…</div>
  if (remote.error) return <div className="page"><p role="alert">{remote.error}</p><button className="subtle-button" onClick={remote.refresh}>다시 시도</button></div>
  if (!member || !currentUser || !session) return <div className="page"><EmptyState icon={Users} title="원우 정보를 찾을 수 없습니다" description="현재 공개 범위에서 확인할 수 없는 프로필입니다." /></div>
  const isAdmin = session.role === 'super_admin'
  const canSee = (field: 'phone' | 'email' | 'company') => member.id === currentUser.id || member.privacy[field] === 'all_members' || (member.privacy[field] === 'members' && Boolean(member.cohort) && member.cohort === currentUser.cohort) || (isAdmin && member.privacy[field] === 'admins')

  return (
    <div className="page detail-page member-detail-page">
      <button className="back-button" onClick={() => navigate('/app/members')}><ArrowLeft />원우 명부</button>
      <section className="member-profile-hero card">
        <div className="member-hero-pattern" />
        <div className="member-hero-content"><Avatar member={member} size="xl" /><div>{member.cohort && <span className="cohort-chip">{member.cohort}</span>}<h1>{member.name}</h1><p>{canSee('company') ? [member.company, member.position].filter(Boolean).join(' · ') : '소속 비공개'}</p><StatusBadge status={member.isStaff && member.role === 'member' ? '교직원' : member.role} /></div></div>
      </section>
      <div className="member-detail-grid">
        {(member.bio || member.tags.length > 0) && <section className="card detail-section">{member.bio && <><h2>소개</h2><p className="bio-text">{member.bio}</p></>}{member.tags.length > 0 && <><h3><Tag />관심 분야</h3><div className="member-tags large">{member.tags.map((tag) => <span key={tag}>#{tag}</span>)}</div></>}</section>}
        <aside className="card contact-card"><h2>연락처</h2><div><Building2 /><span>소속</span><strong>{canSee('company') ? (member.company || '미등록') : '비공개'}</strong></div><div><BriefcaseBusiness /><span>직책</span><strong>{canSee('company') ? (member.position || '미등록') : '비공개'}</strong></div><div><Phone /><span>전화</span><strong>{canSee('phone') ? (member.phone || '미등록') : '비공개'}</strong></div><div><Mail /><span>이메일</span><strong>{canSee('email') ? (member.email || '미등록') : '비공개'}</strong></div><p><ShieldCheck />원우가 설정한 공개 범위에 따라 표시됩니다.</p></aside>
      </div>

    </div>
  )
}
