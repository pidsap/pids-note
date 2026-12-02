import { useReturnPath } from '../lib/returnPath'
import { ArrowRight, Eye, EyeOff, Smartphone } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAppStore } from '../store/AppStore'

export default function LoginPage() {
  const { mode, login, busy, error: storeError, clearError } = useAppStore()
  const navigate = useNavigate()
  const returnTo = useReturnPath()
  const [email, setEmail] = useState(mode === 'local' ? 'demo@korea.ac.kr' : '')
  const [password, setPassword] = useState(mode === 'local' ? 'demo1234' : '')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    clearError()
    if (await login(email, password)) navigate(returnTo)
    else setError('이메일과 비밀번호를 확인해 주세요.')
  }

  return (
    <main className="auth-page">
      <section className="auth-form-side">
        <header className="auth-mobile-logo"><img src="/brand/ku-security-logo-white.png" alt="고려대학교 정보보호대학원" /><p><span>고려대학교 정보보호대학원</span><strong>개인정보·데이터전략 최고위과정</strong></p></header>
        <div className="auth-form-wrap">
          <div className="auth-form-heading"><h1>다시 만나 반갑습니다</h1></div>
          <p className="auth-intro">등록된 이메일로 로그인해 주세요.</p>

          <form onSubmit={submit} className="auth-form">
            <label>이메일 주소<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" placeholder="name@example.com" /></label>
            <label>비밀번호<div className="password-field"><input value={password} onChange={(event) => setPassword(event.target.value)} type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="비밀번호 입력" /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}>{showPassword ? <EyeOff /> : <Eye />}</button></div></label>
            <div className="auth-options"><label className="check-label"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />이메일 기억</label><Link className="text-button" to="/auth/forgot-password">비밀번호 찾기</Link></div>
            {(storeError || error) && <p className="form-message" role="alert">{storeError || error}</p>}
            <button className="primary-button auth-submit" type="submit" disabled={busy}>{busy ? '연결 중…' : '로그인'} {!busy && <ArrowRight />}</button>
          </form>

          <div className="auth-register-link"><span>처음 이용하시나요?</span><Link to="/auth/register">회원 가입</Link></div>
          <Link to="/install" className="install-link"><Smartphone />홈 화면에 앱으로 설치하는 방법 <ArrowRight /></Link>
        </div>
        <footer className="auth-footer"><span>© 2026 Korea University Executive Community</span><nav><Link to="/legal/privacy">개인정보처리방침</Link><Link to="/legal/terms">이용약관</Link></nav></footer>
      </section>
    </main>
  )
}
