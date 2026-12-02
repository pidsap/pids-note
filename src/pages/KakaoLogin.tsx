import { MemberIdentityFields } from '../components/MemberIdentityFields'
import { api } from '../lib/api'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAppStore } from '../store/context'
import { useReturnPath } from '../lib/returnPath'
import './KakaoLogin.css'

export function KakaoLogin({ staff = false }: { staff?: boolean }) {
  const { stage, session, currentUser, register, error, logout } = useAppStore()
  const location = useLocation()
  const back = useReturnPath()
  const [saving, setSaving] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const returning = staff && Boolean(session)
  const [inviteState, setInviteState] = useState<'loading' | 'valid' | 'invalid' | 'error'>('loading')
  const [inviteAttempt, setInviteAttempt] = useState(0)
  useEffect(() => {
    if (!staff) return
    setInviteState('loading')
    let active = true
    const invitation = window.location.hash.slice(1)
    api<{valid: boolean}>('staff-invite', invitation ? { invitation } : {}).then(result => {
      if (active) {
        setInviteState(result.valid ? 'valid' : 'invalid')
        if (result.valid && invitation) history.replaceState(history.state, '', location.pathname + location.search)
      }
    }).catch(() => { if (active) setInviteState('error') })
    return () => { active=false }
  }, [staff, location.pathname, location.search, location.hash, inviteAttempt])
  async function acceptInvite() {
    if (saving) return
    setSaving(true)
    setInviteError('')
    try {
      await api('accept-staff-invite', { confirmed: true })
      window.location.replace(stage === 'onboarding' ? '/onboarding' : '/admin')
    } catch (reason) {
      setInviteError(reason instanceof Error && !(reason instanceof TypeError) ? reason.message : '연결 상태를 확인한 뒤 다시 눌러 주세요.')
      setSaving(false)
    }
  }
  const applying = stage === 'new'
  const loginIssue = new URLSearchParams(location.search).get('login')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    const form = new FormData(event.currentTarget)
    setSaving(true)
    try {
      await register({
        familyName: String(form.get('familyName')).trim(),
        givenName: String(form.get('givenName')).trim(),
        cohort: staff ? '' : '최고위과정 ' + Number(form.get('cohort')) + '기',
        staffSignup: staff,
        shareWork: form.get('shareWork') === 'on',
        email: '',
        password: '',
        company: String(form.get('company')).trim(),
        position: String(form.get('position')).trim(),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="member-access">
      <div className="access-sheet">
        <header className="access-masthead">
          <img src="/brand/ku-security-logo-white.png" alt="고려대학교 정보보호대학원" />
          <p className="access-course">개인정보·데이터전략 최고위과정</p>
        </header>
        <section className="access-content" aria-labelledby="access-title">
          {location.state?.withdrawn && <p role="status">회원 탈퇴를 완료했습니다.</p>}
          <h1 id="access-title">
            {returning ? '교직원으로 전환' : staff ? '교직원 가입' : applying ? '회원 가입' : '원우수첩 로그인'}
          </h1>
          <p className="access-intro">
            {returning ? (currentUser?.name ? currentUser.name + ' 님의' : '현재 로그인한') + ' 계정으로 사진앨범과 수업 일정을 관리할 수 있습니다.' : staff
              ? (applying ? '성과 이름, 소속과 직책을 입력해 주세요. 다음 화면에서 필수 동의를 마치면 명부에 교직원으로 표시됩니다.' : '카카오로 로그인해 교직원으로 가입하세요. 이미 가입하셨다면 로그인 후 원우수첩이 열립니다.')
              : applying
              ? '이름과 기수, 소속과 직책을 입력해 주세요. 다음 화면에서 이용에 동의하면 가입이 끝납니다.'
              : '처음 오셨나요? 카카오로 로그인한 뒤 이름과 기수를 입력해 가입하세요.'}
          </p>

          {!applying && loginIssue && <p className="access-error" role="alert">{loginIssue === 'unavailable' ? '이 계정은 현재 로그인할 수 없습니다.' : '로그인을 완료하지 못했습니다. 이 화면에서 카카오로 다시 로그인해 주세요.'}</p>}
          {staff && inviteState === 'error' ? <div>
            <p className="access-error" role="alert">교직원 가입 링크를 확인하지 못했습니다. 연결 상태를 확인하고 다시 눌러 주세요.</p>
            <button className="access-action" onClick={() => setInviteAttempt(value => value + 1)}>가입 링크 다시 확인</button>
          </div> : staff && (inviteState === 'loading' || ((applying || returning) && inviteState === 'invalid')) ? <p role="status">{inviteState === 'loading' ? '가입 링크를 확인하고 있습니다.' : '교직원에게 전달받은 가입 링크 전체를 열어 주세요.'}</p> : returning ? (
            <>
              {inviteError && <p className="access-error" role="alert">{inviteError}</p>}
              <button className="access-action" disabled={saving} onClick={acceptInvite}>
                {saving ? '전환 중…' : '교직원으로 전환하기'}
              </button>
            </>
          ) : applying ? (
            <form onSubmit={submit} className="access-form">
              <MemberIdentityFields staff={staff} />
              <label className="access-field">소속<input required name="company" autoComplete="organization" maxLength={100} placeholder="학교 또는 기관 이름" /></label>
              <label className="access-field">직책<input required name="position" autoComplete="organization-title" maxLength={100} placeholder="예: 교수, 조교, 팀장" /></label>
              <fieldset className="access-consent">
                <legend>가입 동의</legend>
                <label htmlFor="member-consent">
                  <input id="member-consent" type="checkbox" required />
                  <span>이용약관 및 개인정보 수집·이용에 동의합니다. <small>(필수)</small></span>
                </label>
                <p>이름과 기수는 가입한 원우의 명부에 표시됩니다.</p>
                <label><input name="shareWork" type="checkbox" /><span>{staff ? '모든 기수' : '같은 기수'} 원우에게 소속과 직책을 공개합니다. <small>(선택)</small></span></label>
                <div className="access-documents">
                  <Link to="/legal/terms" target="_blank" rel="noopener">이용약관 보기</Link>
                  <Link to="/legal/privacy" target="_blank" rel="noopener">개인정보처리방침 보기</Link>
                </div>
              </fieldset>
              {error && <p className="access-error" role="alert">{error}</p>}
              <button className="access-action" type="submit" disabled={saving}>
                {saving ? '저장 중…' : '다음 · 가입 동의'}
              </button>
            </form>
          ) : (
            <>
              {error && <p className="access-error" role="alert">{error}</p>}
              <a className="access-action access-kakao" href={'/api/auth/kakao?next=' + encodeURIComponent(staff ? '/staff' : back)}>
                  카카오로 로그인
              </a>
            </>
          )}
        </section>
        <footer className="access-footer">
          <Link to="/install">휴대폰 홈 화면에 추가하는 방법</Link>
          {returning && <Link to="/app">홈으로</Link>}
          {(applying || returning) && <button type="button" onClick={() => void logout()}>로그아웃</button>}
        </footer>
      </div>
    </main>
  )
}
