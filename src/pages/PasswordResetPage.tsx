import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
    } finally {
      setBusy(false)
      setSent(true)
    }
  }

  return <AuthTask title="비밀번호 재설정" description="가입 여부를 노출하지 않도록 모든 요청에 같은 안내를 제공합니다.">
    {sent ? <div className="auth-task-result"><CheckCircle2 /><h2>이메일을 확인해 주세요</h2><p>등록된 계정이라면 잠시 후 만료 시간이 있는 재설정 링크가 도착합니다.</p><Link className="primary-button" to="/auth/login">로그인으로 돌아가기</Link></div> : <form className="auth-form" onSubmit={submit}><label>이메일 주소<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" /></label><button className="primary-button auth-submit" disabled={busy}>{busy ? '요청 중…' : '재설정 링크 받기'} {!busy && <ArrowRight />}</button></form>}
  </AuthTask>
}

export function UpdatePasswordPage() {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [message, setMessage] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (password.length < 8 || password !== confirm) {
      setMessage(password.length < 8 ? '비밀번호는 8자 이상 입력해 주세요.' : '두 비밀번호가 일치하지 않습니다.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      setDone(true)
    } catch {
      setMessage('재설정 링크가 만료되었거나 유효하지 않습니다. 새 링크를 요청해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return <AuthTask title="새 비밀번호 설정" description="다른 서비스에서 사용하지 않는 8자 이상의 비밀번호를 입력하세요.">
    {done ? <div className="auth-task-result"><CheckCircle2 /><h2>비밀번호를 변경했습니다</h2><p>새 비밀번호로 다시 로그인해 주세요.</p><Link className="primary-button" to="/auth/login">로그인하기</Link></div> : <form className="auth-form" onSubmit={submit}><label>새 비밀번호<input required type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label><label>새 비밀번호 확인<input required type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} /></label>{message && <p className="form-message" role="alert">{message}</p>}<button className="primary-button auth-submit" disabled={busy}>{busy ? '변경 중…' : '비밀번호 변경'} {!busy && <ArrowRight />}</button></form>}
  </AuthTask>
}

function AuthTask({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return <main className="auth-task-page"><header><Link to="/auth/login" aria-label="로그인으로 돌아가기"><ArrowLeft /></Link><img src="/brand/ku-security-logo-crimson.png" alt="고려대학교 정보보호대학원" /></header><section><span className="auth-task-icon"><KeyRound /></span><h1>{title}</h1><p>{description}</p>{children}</section></main>
}
