import { nameParts } from '../lib/memberName.mjs'
import { MemberIdentityFields } from '../components/MemberIdentityFields'
import DevicePushSettings from '../components/DevicePushSettings'
import { Bell, Camera, Check, ChevronRight, ClipboardList, KeyRound, LockKeyhole, LogOut, Mail, Save, Send, ShieldCheck, Smartphone, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { NavLink, useNavigate, useParams } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'
import { Avatar, Modal, PageHeader } from '../components/UI'
import type { DataRequest, PrivacySettings } from '../types'

const tabs = [
  { key: 'profile', label: '프로필', icon: UserRound },
  { key: 'privacy', label: '공개', icon: ShieldCheck },
  { key: 'security', label: '보안', icon: LockKeyhole },
  { key: 'notifications', label: '알림', icon: Bell },
  { key: 'requests', label: '데이터', icon: ClipboardList },
]

export default function SettingsPage() {
  const { section = 'profile' } = useParams()
  const navigate = useNavigate()
  const { currentUser, session, state, updateProfile, updateProfilePhoto, updatePrivacy, updateSettings, submitDataRequest, logout, withdrawSelf, clearError, error, mode } = useAppStore()
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [photoMessage, setPhotoMessage] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const flash = () => { setSaved(true); window.setTimeout(() => setSaved(false), 1800) }

  if (!currentUser || !session) return null

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = new FormData(event.currentTarget)
    const familyName = String(form.get('familyName')).trim()
    const givenName = String(form.get('givenName')).trim()
    const previous = nameParts(currentUser.name, currentUser)
    const names = previous.familyName === familyName && previous.givenName === givenName ? {} : { familyName, givenName }
    if (await updateProfile({ ...names, cohort: form.get('cohort') ? '최고위과정 ' + form.get('cohort') + '기' : '', company: String(form.get('company')), position: String(form.get('position')), phone: String(form.get('phone')), email: String(form.get('email')), bio: String(form.get('bio')), tags: String(form.get('tags')).split(',').map((item) => item.trim()).filter(Boolean) })) flash()
  }

  const changePhoto = async (file?: File) => {
    if (!file) return
    setPhotoBusy(true); setPhotoMessage('')
    const updated = await updateProfilePhoto(file)
    setPhotoBusy(false)
    setPhotoMessage(updated ? '프로필 사진을 변경했습니다.' : '사진을 변경하지 못했습니다.')
    if (updated) flash()
  }

  const savePrivacy = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = new FormData(event.currentTarget)
    if (await updatePrivacy({ phone: String(form.get('phone')) as PrivacySettings['phone'], email: String(form.get('email')) as PrivacySettings['email'], company: String(form.get('company')) as PrivacySettings['company'] })) flash()
  }

  const requestData = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = new FormData(event.currentTarget)
    const element = event.currentTarget
    if (!await submitDataRequest(String(form.get('requestType')) as DataRequest['requestType'], String(form.get('description')))) return
    element.reset(); flash()
  }

  const handleLogout = async () => {
    if (await logout()) navigate('/auth/login')
  }

  return (
    <div className="page settings-page">
      <PageHeader eyebrow="MY ACCOUNT" title="내 정보" />
      {saved && <div className="save-toast" role="status"><Check />변경사항을 저장했습니다.</div>}
      <div className="settings-layout">
        <aside className="settings-nav card">{tabs.map(({ key, label, icon: Icon }) => <NavLink key={key} to={`/app/settings/${key}`} className={section === key ? 'active' : ''}><Icon /><span>{label}</span><ChevronRight /></NavLink>)}</aside>
        <section className="settings-panel card">
          {section === 'profile' && <form onSubmit={saveProfile}><header><h2>기본 프로필</h2><NavLink className="text-button" to="/app/settings/privacy">명부 공개 범위 바꾸기</NavLink></header><div className="profile-photo-setting"><Avatar member={currentUser} size="xl" /><div><strong>{currentUser.name}</strong><span>{[currentUser.isStaff && '교직원', currentUser.cohort].filter(Boolean).join(' · ')}</span><label className="text-button photo-change file-picker"><Camera />{photoBusy ? '처리 중…' : '사진 변경'}<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" disabled={photoBusy} onChange={(event) => { void changePhoto(event.target.files?.[0]); event.currentTarget.value = '' }} /></label></div></div>{error && !confirmLeave && <p role="alert">{error}</p>}{photoMessage && <p className="profile-photo-message" role="status">{photoMessage}</p>}<div className="form-grid"><MemberIdentityFields member={currentUser} staff={currentUser.isStaff} /><label>소속<input name="company" defaultValue={currentUser.company} /></label><label>직책<input name="position" defaultValue={currentUser.position} /></label><label>전화번호<input name="phone" defaultValue={currentUser.phone} /></label><label>연락 이메일<input name="email" type="email" defaultValue={currentUser.email} /></label><label className="span-2">소개<textarea name="bio" rows={5} defaultValue={currentUser.bio} /></label><label className="span-2">관심 분야 <small>쉼표로 구분</small><input name="tags" defaultValue={currentUser.tags.join(', ')} /></label></div><div className="form-actions"><button className="primary-button"><Save />저장하기</button></div></form>}

          {section === 'privacy' && <form onSubmit={savePrivacy}><header><h2>정보 공개 범위</h2><p>가입할 때 비공개로 선택한 항목도 여기에서 언제든 바꿀 수 있습니다. 항목별로 선택한 뒤 저장하세요.</p></header>{error && <p role="alert">{error}</p>}<div className="privacy-rows"><PrivacyRow name="company" label="소속과 직책" defaultValue={currentUser.privacy.company} /><PrivacyRow name="phone" label="전화번호" defaultValue={currentUser.privacy.phone} /><PrivacyRow name="email" label="이메일" defaultValue={currentUser.privacy.email} /></div><div className="form-actions"><button className="primary-button"><Save />저장</button></div></form>}

          {section === 'security' && <div><header><h2>보안 설정</h2></header><div className="security-list"><article><span><KeyRound /></span><div><strong>{mode === 'local' ? '비밀번호' : '카카오 계정'}</strong></div><button className="subtle-button" onClick={() => mode === 'local' ? navigate('/auth/forgot-password') : window.location.assign('/api/auth/kakao?reauth=1&next=/app/settings/security')}>{mode === 'local' ? '변경' : '재인증'}</button></article></div></div>}

          {section === 'notifications' && <div><header><h2>알림 설정</h2></header><DevicePushSettings key={session.userId} /><h3>받을 소식 선택</h3><div className="notification-settings"><ToggleSetting icon={MegaphoneIcon} label="공지" description="새 공지·중요 안내" checked={state.settings.noticePush} onChange={(value) => void updateSettings({ noticePush: value })} /><ToggleSetting icon={BookIcon} label="수업" description="등록·변경·자료" checked={state.settings.classPush} onChange={(value) => void updateSettings({ classPush: value })} /><ToggleSetting icon={CalendarIcon} label="원우 소식" description="행사·경조사 새 글" checked={state.settings.eventPush} onChange={(value) => void updateSettings({ eventPush: value })} /></div></div>}

          {section === 'requests' && <div><header><h2>내 데이터 요청</h2><p>본인 정보의 열람, 정정, 삭제 또는 처리 제한을 요청할 수 있습니다.</p></header><form className="data-request-form" onSubmit={requestData}><label>요청 유형<select name="requestType" defaultValue="access"><option value="access">내 정보 열람</option><option value="correction">정보 정정</option><option value="deletion">정보 삭제</option><option value="restriction">처리 제한</option><option value="export">내보내기</option></select></label><label>요청 내용<textarea required name="description" rows={4} maxLength={500} placeholder="확인이 필요한 내용을 구체적으로 적어 주세요." /></label><button className="primary-button"><Send />요청 접수</button></form><section className="request-history"><h3>처리 이력</h3>{state.dataRequests.length === 0 ? <p className="request-empty">접수된 요청이 없습니다.</p> : state.dataRequests.map((request) => <article key={request.id}><div><strong>{requestLabel(request.requestType)}</strong><p>{request.description}</p><small>{new Date(request.createdAt).toLocaleDateString('ko-KR')}</small></div><span className={`request-status status-${request.status}`}>{requestStatus(request.status)}</span></article>)}</section></div>}
        </section>
      </div>
      <button type="button" className="settings-logout-button" onClick={() => void handleLogout()}><LogOut />로그아웃</button>
      <button type="button" className="self-withdraw" onClick={() => { clearError(); setConfirmLeave(true) }}>회원 탈퇴</button>
      {confirmLeave && <Modal title="탈퇴하시겠습니까?" onClose={() => { if (!leaving) setConfirmLeave(false) }}>
        <div className="withdraw-confirm">
          <p>탈퇴하면 원우 명부에서 빠지고 모든 기기에서 로그아웃됩니다. 나중에 같은 카카오 계정으로 다시 가입할 수 있습니다.</p>
          {error && <p role="alert">{error}</p>}
          <div><button className="subtle-button" disabled={leaving} onClick={() => setConfirmLeave(false)}>취소</button>
            <button className="danger-button" disabled={leaving} onClick={async () => {
              setLeaving(true)
              try {
                if (await withdrawSelf()) navigate('/auth/login', { replace: true, state: { withdrawn: true } })
              } finally { setLeaving(false) }
            }}>{leaving ? '탈퇴 처리 중…' : '탈퇴하기'}</button></div>
        </div>
      </Modal>}
    </div>
  )
}

function PrivacyRow({ name, label, defaultValue }: { name: string; label: string; defaultValue: string }) {
  return <div><span><strong>{label}</strong></span><select aria-label={label + ' 공개 범위'} name={name} defaultValue={defaultValue}><option value="members">같은 기수 원우</option><option value="all_members">모든 기수 원우</option><option value="admins">교직원만</option><option value="hidden">비공개</option></select></div>
}

function ToggleSetting({ icon: Icon, label, description, checked, onChange }: { icon: typeof Bell; label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <div><span><Icon /></span><div><strong>{label}</strong><p>{description}</p></div><label className="switch"><input type="checkbox" role="switch" aria-label={label + ' 알림'} checked={checked} onChange={(event) => onChange(event.target.checked)} /><i /></label></div>
}

const MegaphoneIcon = Bell
const BookIcon = Mail
const CalendarIcon = Smartphone

function requestLabel(type: DataRequest['requestType']) {
  return ({ access: '내 정보 열람', correction: '정보 정정', deletion: '정보 삭제', restriction: '처리 제한', export: '내보내기' } as const)[type]
}

function requestStatus(status: DataRequest['status']) {
  return ({ received: '접수', in_progress: '처리 중', completed: '완료', rejected: '반려' } as const)[status]
}
