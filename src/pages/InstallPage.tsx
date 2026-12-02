import { ArrowLeft, Check, Copy, EllipsisVertical, Share } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { canInstall, requestInstallation } from '../lib/install'
import safariIcon from '../assets/install/safari.webp'
import chromeIcon from '../assets/install/chrome.webp'
import './InstallPage.css'

const handbookAddress = 'https://pidsap.vercel.app'
const devices = ['ios', 'android'] as const
type Device = typeof devices[number]

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return <li><span className="setup-number" aria-hidden="true">{number}</span>
    <div><h2>{title}</h2>{children}</div>
  </li>
}

export default function InstallPage() {
  const [device, setDevice] = useState<Device>(/Android/i.test(navigator.userAgent) ? 'android' : 'ios')
  const [available, setAvailable] = useState(canInstall)
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  const [installFeedback, setInstallFeedback] = useState('')
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const ios = device === 'ios'
  const browser = ios ? '사파리' : '크롬'

  useEffect(() => {
    const update = () => setAvailable(canInstall())
    window.addEventListener('installavailability', update)
    return () => window.removeEventListener('installavailability', update)
  }, [])

  function choose(next: Device) {
    setDevice(next)
    setCopyStatus('idle')
    setInstallFeedback('')
  }
  function moveTab(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
    event.preventDefault()
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : ios ? 1 : 0
    choose(devices[index])
    tabs.current[index]?.focus()
  }
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(handbookAddress)
      setCopyStatus('copied')
    } catch { setCopyStatus('manual') }
  }
  async function addIcon() {
    try {
      const outcome = await requestInstallation()
      setInstallFeedback(outcome === 'accepted' ? '휴대폰 홈 화면에서 원우수첩을 찾아보세요.' : '아래 순서로도 원우수첩을 추가할 수 있습니다.')
    } catch { setInstallFeedback('아래 순서에 따라 홈 화면에 추가해 주세요.') }
  }
  return <main className="setup-guide">
    <header className="setup-nav"><Link to="/app"><ArrowLeft aria-hidden="true" />원우수첩 홈</Link>
      <img src="/brand/ku-security-logo-crimson.png" alt="고려대학교 정보보호대학원" /></header>
    <div className="setup-content">
      <header className="setup-intro">
        <img src="/icons/apple-touch-icon.png" width="58" height="58" alt="원우수첩 앱 아이콘" />
        <h1>홈 화면에 추가하기</h1>
        <p>휴대폰 첫 화면에 원우수첩을 두면 다음부터는 아이콘을 눌러 바로 열 수 있어요.</p>
      </header>
      <div className="setup-tabs" role="tablist" aria-label="내 휴대폰 선택">
        {devices.map((key,i) => <button type="button" key={key} ref={el => { tabs.current[i]=el }} role="tab" id={'tab-'+key}
          aria-selected={key===device} aria-controls={'steps-'+key} tabIndex={key===device ? 0 : -1}
          onClick={() => choose(key)} onKeyDown={moveTab}>{key==='ios' ? '아이폰' : '갤럭시·안드로이드'}</button>)}
      </div>
      {devices.filter(key => key!==device).map(key => <div key={key} id={'steps-'+key} role="tabpanel" aria-labelledby={'tab-'+key} hidden />)}
      <section id={'steps-'+device} role="tabpanel" aria-labelledby={'tab-'+device}>
        {!ios && available && <div className="setup-shortcut">
          <button type="button" onClick={addIcon}>홈 화면에 원우수첩 추가</button>
          <p>누르면 확인 창이 열려요. ‘설치’를 눌러 주세요.</p>
        </div>}
        {installFeedback && <p role="status">{installFeedback}</p>}
        <ol className="setup-steps" role="list">
          <Step number={1} title="원우수첩 주소를 복사하세요">
            <div className="setup-address">
              <span>{handbookAddress}</span>
              <button type="button" onClick={copyAddress}>{copyStatus === 'copied' ? <Check /> : <Copy />}주소 복사</button>
            </div>
            {copyStatus !== 'idle' && <p role="status">{copyStatus === 'copied' ? '복사했어요. 이제 ' + browser + ' 앱을 여세요.' : '위 주소를 길게 누른 뒤 ‘복사’를 누르세요.'}</p>}
          </Step>
          <Step number={2} title={browser + ' 앱을 여세요'}>
            <figure className="setup-browser">
              <img src={ios ? safariIcon : chromeIcon} alt={ios ? '파란 나침반 모양의 사파리 아이콘' : '빨강·노랑·초록색 원 모양의 크롬 아이콘'} width="54" height="54" />
              <figcaption><strong>{ios ? 'Safari' : 'Chrome'}</strong><span>휴대폰에서 이 그림을 찾으세요.</span></figcaption>
            </figure>
            <p>앱을 열고 주소창을 길게 누르세요. <b>붙여넣기</b>를 선택한 뒤 키보드의 <b>이동</b>을 누르세요.</p>
          </Step>
          <Step number={3} title={ios ? '공유 버튼을 누르세요' : '점 세 개 버튼을 누르세요'}>
            {ios ? <p><Share aria-label="공유" /> 네모 위로 화살표가 나온 버튼이에요. 보이지 않으면 주소창 옆 메뉴를 열고 <b>공유</b>를 누르세요.</p> :
              <p><EllipsisVertical aria-label="더보기" /> 주소창 오른쪽에 있어요. 메뉴에서 <b>설치 및 바로가기 만들기</b> 또는 <b>홈 화면에 추가</b>를 누르세요.</p>}
          </Step>
          <Step number={4} title={ios ? '홈 화면에 추가하세요' : '설치를 마치세요'}>
            <p>{ios ? <>목록을 위로 밀어 <b>홈 화면에 추가</b>를 찾으세요. ‘웹 앱으로 열기’가 보이면 켠 뒤 <b>추가</b>를 누르세요.</> :
              <>확인 창에서 <b>설치</b> 또는 <b>추가</b>를 누르세요. 휴대폰 첫 화면에 원우수첩 아이콘이 생겨요.</>}</p>
          </Step>
        </ol>
        <details className="setup-notifications"><summary>새 공지 알림도 받으려면</summary>
          <p>홈 화면의 원우수첩을 열고 로그인하세요. <b>알림함 → 이 기기에서 알림 켜기</b>를 누르고 휴대폰이 물으면 <b>허용</b>을 선택하세요.</p></details>
      </section>
    </div>
  </main>
}
