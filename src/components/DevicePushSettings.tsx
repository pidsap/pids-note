import {api} from '../lib/api'
import { Bell } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { currentPushSubscription, pushPrerequisite, registeredForUser, isIos, isStandalone, usesCurrentPushKey } from '../lib/push'
import { useAppStore } from '../store/AppStore'

export default function DevicePushSettings({ onboarding = false }: { onboarding?: boolean }) {
  const { session, mode, enablePushNotifications, disablePushNotifications } = useAppStore()
  const userId = session?.userId
  const skipKey = `ku-push-guide:${mode}:${userId}:${isStandalone() ? 'installed' : 'browser'}`
  const [hidden, setHidden] = useState(() => onboarding && localStorage.getItem(skipKey) === 'later')
  const [enabled, setEnabled] = useState<boolean | null>(false)
  const [checking, setChecking] = useState(mode === 'server')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const [completed, setCompleted] = useState(false)
  const [message, setMessage] = useState('')
  const issue = mode === 'server' ? pushPrerequisite() : ''

  useEffect(() => {
    if (!userId || mode === 'local' || hidden || busy) return
    let active = true
    let latest = 0
    const check = async () => {
      const request = ++latest
      setChecking(true)
      try {
        const subscription = !pushPrerequisite() && await currentPushSubscription()
        const registered = Boolean(subscription && usesCurrentPushKey(subscription) && await registeredForUser(userId, subscription))
        if (active && request === latest) setEnabled(registered)
      } catch {
        if (active && request === latest) setEnabled(null)
      } finally {
        if (active && request === latest) setChecking(false)
      }
    }
    void check()
    window.addEventListener('focus', check)
    const onVisible = () => { if (document.visibilityState === 'visible') void check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { active = false; window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', onVisible) }
  }, [userId, mode, hidden, busy, revision])

  const configure = async () => {
    setBusy(true)
    setMessage('')
    try {
      const result = enabled ? await disablePushNotifications() : await enablePushNotifications()
      setMessage(result.message)
      if (result.ok) {
        setEnabled(!enabled)
        if (onboarding && !enabled) setCompleted(true)
      }
    } finally {
      setBusy(false)
    }
  }

  if (onboarding && hidden) return null
  if (completed) return <section className="card push-onboarding" role="status">
    <h2>이 기기에서 알림을 받습니다</h2>
    <p>내 정보 → 알림에서 받을 소식을 고를 수 있어요.</p>
    <button className="text-button" onClick={() => setHidden(true)}>완료</button>
  </section>
  if (onboarding && (enabled || checking)) return null
  const install = issue && isIos() && !isStandalone()
  const denied = mode === 'server' && !install && 'Notification' in window && Notification.permission === 'denied'
  const granted = mode === 'server' && 'Notification' in window && Notification.permission === 'granted'
  const retry = () => { setMessage(''); setRevision(previous => previous + 1) }
  const recovery = isIos()
    ? '휴대폰 설정에서 ‘알림’을 열고 ‘원우수첩’을 찾아 ‘알림 허용’을 켜 주세요.'
    : /Android/i.test(navigator.userAgent) && /Chrome/i.test(navigator.userAgent) && !/SamsungBrowser|EdgA/i.test(navigator.userAgent)
    ? '크롬에서 원우수첩을 연 뒤 주소창 왼쪽의 사이트 설정 버튼을 누르세요. ‘권한 → 알림’에서 알림을 허용해 주세요.'
    : '브라우저의 사이트 설정에서 원우수첩을 찾아 알림을 허용해 주세요.'
  const action = install ? <Link className="primary-button" to="/install">홈 화면에 추가하는 방법</Link>
    : denied || enabled === null ? <button className="subtle-button" disabled={checking} onClick={retry}>알림 상태 다시 확인</button>
    : issue ? <Link className="subtle-button" to="/install">이 기기에서 여는 방법</Link>
    : <button type="button" className={enabled ? 'text-button' : 'primary-button'} disabled={busy || checking} onClick={() => void configure()}>
        {busy ? '처리 중…' : enabled ? '알림 끄기' : onboarding ? '알림 켜기' : '이 기기에서 알림 켜기'}
      </button>
  const feedback = message && <p className="security-message" role="status">{message}</p>
  const description = denied ? recovery : issue || (enabled === null ? '연결 상태를 확인한 뒤 다시 확인해 주세요.'
    : enabled ? '시험 알림을 보내 이 기기에 표시되는지 확인할 수 있습니다.'
    : granted ? '아래 버튼을 눌러 이 기기에서 원우수첩 소식을 받으세요.'
    : '새 공지와 수업 소식을 받으려면 아래 버튼을 누른 뒤, 알림을 보낼지 묻는 창에서 ‘허용’을 선택하세요.')
  if (onboarding) return <section className="card push-onboarding" aria-label="이 기기 알림 설정">
    <h2><Bell aria-hidden="true" />새 소식을 알림으로 받을까요?</h2>
    <p>{description}</p>
    <div className="push-actions">{action}
      <button type="button" className="text-button" disabled={busy} onClick={() => {
        localStorage.setItem(skipKey, 'later')
        setHidden(true)
      }}>나중에</button>
    </div>
    {feedback}
  </section>
  const heading = checking ? '알림 상태를 확인하고 있어요' : install ? '홈 화면에서 알림을 켜 주세요'
    : denied ? '알림이 차단되어 있어요' : issue || enabled === null ? '알림 설정을 확인해 주세요'
    : enabled ? '이 기기의 알림이 켜져 있어요' : '이 기기의 알림이 꺼져 있어요'
  return <section className="device-alert-panel" aria-label="이 기기 알림 설정">
    <h2><Bell aria-hidden="true" />{heading}</h2>
    {!checking && <><p>{description}</p>
      <div className="device-alert-actions">
        {enabled && !issue && <button className="subtle-button" disabled={busy} onClick={async()=>{
          setBusy(true)
          try {
            const sub=await currentPushSubscription()
            if(!sub)throw new Error('이 기기의 알림을 다시 켜 주세요.')
            await api('pushTest',{endpoint:sub.endpoint})
            setMessage('시험 알림을 예약했습니다. 잠시 후 이 기기의 알림을 확인해 주세요.')
          } catch(e){setMessage(e instanceof Error?e.message:'시험 알림을 요청하지 못했습니다.')}
          finally{setBusy(false)}
        }}>이 기기에 시험 알림 보내기</button>}
        {action}
      </div></>}
    {feedback}
  </section>
}
