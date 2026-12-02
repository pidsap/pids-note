import { MemberIdentityFields } from '../components/MemberIdentityFields'
import { ArrowLeft, ArrowRight, CheckCircle2, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'

export default function RegisterPage() {
  const { register, busy, error, clearError } = useAppStore()
  const [completed, setCompleted] = useState(false)
  const [message, setMessage] = useState('')
  const [agreed, setAgreed] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    clearError()
    setMessage('')
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    if (password !== String(form.get('passwordConfirm'))) {
      setMessage('비밀번호가 서로 다릅니다.')
      return
    }
    if (!agreed) {
      setMessage('약관과 개인정보 수집·이용에 동의해 주세요.')
      return
    }
    const ok = await register({
      familyName: String(form.get('familyName')).trim(),
      givenName: String(form.get('givenName')).trim(),
      email: String(form.get('email')),
      password,
      position: String(form.get('position') || '').trim(),
      company: String(form.get('company')),
      cohort: '최고위과정 ' + form.get('cohort') + '기',
    })
    if (ok) setCompleted(true)
    else setMessage('입력 내용을 확인해 주세요.')
  }

  return <main className="register-page">
    <header><Link to="/auth/login" aria-label="로그인으로 돌아가기"><ArrowLeft /></Link><img src="/brand/ku-security-logo-crimson.png" alt="고려대학교 정보보호대학원" /><span>원우수첩</span></header>
    {completed ? <section className="register-complete">
      <CheckCircle2 />
      <h1>가입을 완료했습니다</h1>
      <p>원우수첩을 이용할 수 있습니다.</p>
      <Link className="primary-button" to="/auth/login">로그인으로 돌아가기</Link>
    </section> : <section>
      <p className="register-course"><span>고려대학교 정보보호대학원</span><strong>개인정보·데이터전략 최고위과정</strong></p>
      <span className="register-icon"><UserPlus /></span>
      <h1>회원 가입</h1>
      <p className="register-intro">정보를 입력하고 가입하면 바로 원우수첩을 이용할 수 있습니다.</p>
      <form className="register-form" onSubmit={submit}>
        <MemberIdentityFields />
        <label>이메일<input name="email" required type="email" autoComplete="email" placeholder="name@example.com" /></label>
        <label>소속<input required name="company" maxLength={120} autoComplete="organization" placeholder="회사 또는 기관명" /></label>
        <label>직책<input required name="position" maxLength={100} autoComplete="organization-title" /></label>
        <label>비밀번호<input name="password" required type="password" minLength={8} autoComplete="new-password" placeholder="8자 이상" /></label>
        <label>비밀번호 확인<input name="passwordConfirm" required type="password" minLength={8} autoComplete="new-password" placeholder="한 번 더 입력" /></label>
        <label className="register-consent"><input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} /><span><strong>약관 및 개인정보 수집·이용 동의</strong><small><Link to="/legal/terms" target="_blank">이용약관</Link> · <Link to="/legal/privacy" target="_blank">개인정보처리방침</Link></small></span></label>
        {(error || message) && <p className="form-message" role="alert">{error || message}</p>}
        <button className="primary-button register-submit" disabled={busy}>{busy ? '가입 중…' : '회원 가입'} {!busy && <ArrowRight />}</button>
      </form>
      <p className="register-login">이미 계정이 있나요? <Link to="/auth/login">로그인</Link></p>
    </section>}
  </main>
}
