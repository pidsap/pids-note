import { ArrowLeft, ChevronDown } from 'lucide-react'
import { useEffect } from 'react'
import { useAppStore } from '../store/context'
import './Documents.css'
import { Link } from 'react-router-dom'

const privacySections = [
  ['처리하는 정보', '카카오 로그인용 서비스 회원번호, 가입 시 입력하는 성명·소속·직책과 원우 기수, 사용자가 직접 입력한 연락처·소개를 처리합니다. 알림을 켠 기기의 푸시 구독 정보, 공지 확인, 행사 신청과 교직원의 관리 작업 기록도 서비스 운영을 위해 저장합니다.'],
  ['이용 목적과 보유', '원우 인증, 수업·공지 제공, 원우 간 교류와 안전한 운영에만 사용합니다. 탈퇴 또는 목적 달성 시 관련 법령과 운영 정책에 따른 기간이 지나면 삭제하거나 분리 보관합니다.'],
  ['공개 범위', '가입과 동의를 마친 원우는 명부에서 기수에 관계없이 다른 원우의 이름과 기수를 확인할 수 있습니다. 소속과 직책, 전화번호, 이메일은 가입 후에도 내 정보의 공개 화면에서 항목별로 공개 범위를 바꿀 수 있습니다. 비공개 항목은 다른 일반 원우의 검색 결과와 API 응답에 포함하지 않습니다.'],
  ['사진과 파일', '사진과 수업 자료는 서버에서 열람 자격을 확인한 뒤 제공합니다. 사진 삭제를 원하면 내 정보에서 데이터 요청을 접수할 수 있습니다.'],
  ['이용자의 권리', '본인 정보 열람·정정·삭제·처리 제한을 요청할 수 있습니다. 요청 결과와 처리 이력은 내 정보에서 확인합니다.'],
]

const termsSections = [
  ['서비스 성격', '본 서비스는 고려대학교 정보보호대학원 개인정보·데이터전략 최고위과정에 가입한 원우와 교직원을 위한 비공개 커뮤니티입니다. 계정을 다른 사람과 공유할 수 없습니다.'],
  ['커뮤니티 이용', '타인의 개인정보, 사진과 게시물을 동의 없이 외부에 전달하지 않습니다. 불법·모욕·광고성 콘텐츠는 운영 정책에 따라 숨김 또는 삭제될 수 있습니다.'],
  ['행사와 외부 결제', '원우 행사의 결제와 참가비 수납은 서비스 밖에서 진행합니다. 외부 행사와 거래의 조건은 주최자가 별도로 안내합니다.'],
  ['계정 보호', '사용자는 비밀번호와 인증 수단을 안전하게 관리해야 합니다. 분실·도용이 의심되면 즉시 카카오 계정의 비밀번호를 변경해야 합니다.'],
  ['운영 변경', '중요한 약관 변경은 시행 전에 앱 내 공지로 안내합니다. 필수 약관이 변경되면 다시 동의를 요청할 수 있습니다.'],
]

export default function LegalPage({ type }: { type: 'privacy' | 'terms' }) {
  const isPrivacy = type === 'privacy'
  const sections = isPrivacy ? privacySections : termsSections
  const { session, needsOnboarding } = useAppStore()
  const back = needsOnboarding ? '/onboarding' : session ? '/app' : '/auth/login'
  const backLabel = needsOnboarding ? '가입 동의' : session ? '원우수첩 홈' : '로그인'
  useEffect(() => {
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView()
  }, [type])
  return (
    <main className="document-sheet">
      <header className="document-brand"><img src="/brand/ku-security-logo-crimson.png" alt="고려대학교 정보보호대학원" /></header>
      <article className="document-body">
        <Link className="document-back" to={back}><ArrowLeft aria-hidden="true" />{backLabel}{needsOnboarding ? '로' : '으로'} 돌아가기</Link>
        <h1>{isPrivacy ? '개인정보처리방침' : '서비스 이용약관'}</h1>
        <p className="document-date"><time dateTime="2026-08-19">2026년 8월 19일 시행</time> · 버전 1.0</p>
        <details className="document-index">
          <summary>목차 <ChevronDown aria-hidden="true" /></summary>
          <nav aria-label="문서 목차"><ol>{sections.map(([title], i) =>
            <li key={title}><a href={'#section-' + (i + 1)}>{title}</a></li>)}</ol></nav>
        </details>
        {sections.map(([title, body], i) => <section className="document-section" key={title} id={'section-' + (i + 1)}>
          <h2>{title}</h2><p>{body}</p>
        </section>)}

      </article>
    </main>
  )
}
