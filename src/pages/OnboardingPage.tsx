import { useReturnPath } from '../lib/returnPath'
import { ArrowRight, ExternalLink } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import './Documents.css'
import { useAppStore } from '../store/AppStore'

export default function OnboardingPage() {
  const { currentUser, completeOnboarding, logout, busy, mode, error } = useAppStore()
  const navigate = useNavigate()
  const returnTo = useReturnPath()
  const [required, setRequired] = useState({ terms: false, privacy: false, community: false, photo: false })
  const [contactSharing, setContactSharing] = useState(false)
  const [marketing, setMarketing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const allRequired = Object.values(required).every(Boolean)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!allRequired || saving || busy) return
    setSaving(true)
    setFailed(false)
    try {
      const ok = await completeOnboarding({ contactSharing, marketing })
      if (!ok) setFailed(true)
      else if (mode === 'local') navigate(returnTo, { replace: true })
    } finally {
      setSaving(false)
    }
  }

  const toggleRequired = (key: keyof typeof required) => setRequired((previous) => ({ ...previous, [key]: !previous[key] }))

  return <main className="document-sheet">
    <header className="document-brand"><img src="/brand/ku-security-logo-crimson.png" alt="고려대학교 정보보호대학원" /></header>
    <section className="document-body consent-body">
      <h1>이용 전 확인해 주세요</h1>
      <p className="consent-intro">{currentUser?.name ?? '원우'}님, 필수 항목 4개에 동의하고 아래 버튼을 누르면 가입이 완료됩니다.</p>
      <form onSubmit={submit}>
        <fieldset className="agreement-list" disabled={saving}>
          <legend>필수 동의</legend>
          <label className="agreement-all">
            <input type="checkbox" checked={allRequired}
              ref={input => { if (input) input.indeterminate = !allRequired && Object.values(required).some(Boolean) }}
              onChange={e => { const v = e.target.checked; setRequired({ terms: v, privacy: v, community: v, photo: v }) }} />
            필수 항목 모두 동의
          </label>
          <Consent checked={required.terms} onChange={() => toggleRequired('terms')} label="서비스 이용약관" href="/legal/terms" />
          <Consent checked={required.privacy} onChange={() => toggleRequired('privacy')} label="개인정보 수집·이용" href="/legal/privacy" />
          <Consent checked={required.community} onChange={() => toggleRequired('community')} label="커뮤니티 이용규칙" detail="다른 원우의 개인정보와 사진을 동의 없이 외부에 공유하지 않습니다." />
          <Consent checked={required.photo} onChange={() => toggleRequired('photo')} label="프로필·행사 사진 안내" detail="사진은 열람 권한이 있는 원우에게 공개됩니다. 내 정보에서 사진 삭제를 요청할 수 있습니다." />
        </fieldset>
        <fieldset className="agreement-list optional-agreements" disabled={saving}>
          <legend>선택 동의</legend>
          <p>선택하지 않아도 가입할 수 있습니다.</p>
          <Consent checked={contactSharing} onChange={() => setContactSharing(!contactSharing)} label="연락처 공개" detail="같은 기수 원우에게 내 전화번호와 이메일을 공개합니다. 내 정보에서 언제든 변경할 수 있습니다." />
          <Consent checked={marketing} onChange={() => setMarketing(!marketing)} label="광고성 정보 알림 수신" />
        </fieldset>
        {failed && <p className="form-message" role="alert">{error || '연결 상태를 확인한 뒤 다시 눌러 주세요.'}</p>}
        <button className="primary-button consent-submit" disabled={!allRequired || busy || saving}>{saving ? '저장 중…' : '동의하고 시작하기'} <ArrowRight aria-hidden="true" /></button>
      </form>
      {mode === 'server' && <button className="subtle-button" disabled={saving} onClick={() => void logout()}>나중에 계속하기 · 로그아웃</button>}
    </section>
  </main>
}

function Consent({ checked, onChange, label, detail, href }: {
  checked: boolean; onChange: () => void; label: string; detail?: string; href?: string
}) {
  const id = useId()
  return <div className="agreement-row">
    <label>
      <input type="checkbox" checked={checked} onChange={onChange} aria-describedby={detail ? id : undefined} />
      <span>{label}</span>
    </label>
    {href && <Link to={href} target="_blank" rel="noopener" aria-label={label + ' 전문 보기 (새 창)'}>전문 보기 <ExternalLink aria-hidden="true" /></Link>}
    {detail && <p id={id}>{detail}</p>}
  </div>
}
