import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Avatar } from './components/UI'
import { seedState } from './data/seed'
import App from './App'
import { AppStoreProvider } from './store/AppStore'

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppStoreProvider><App /></AppStoreProvider>
    </MemoryRouter>,
  )
}

describe('원우수첩', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('프로필 사진 읽기에 실패하면 이름을 표시하고 다른 사진으로 바꾸면 다시 불러온다', () => {
    const member = { name: '한지은', givenName: '지은', accent: '#78152b', avatarUrl: '/api/photo/one' }
    const view = render(<Avatar member={member} />)
    fireEvent.error(view.container.querySelector('img')!)
    expect(screen.getByText('지은')).toBeVisible()
    expect(view.container.querySelector('img')).toBeNull()
    view.rerender(<Avatar member={{ ...member, avatarUrl: '/api/photo/two' }} />)
    expect(view.container.querySelector('img')).toHaveAttribute('src', '/api/photo/two')
    expect(screen.queryByText('지은')).toBeNull()
  })

  it('예전에 저장한 공지의 작성자와 교직원 전용 공개 대상을 현재 명칭으로 보여준다', async () => {
    const state = structuredClone(seedState)
    Object.assign(state.notices[0], { author: '관리자', target: '관리자' })
    localStorage.setItem('ku-executive-demo-state-v1', JSON.stringify(state))
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/app/notices/' + state.notices[0].id)
    const heading = await screen.findByRole('heading', { name: state.notices[0].title })
    const metadata = heading.closest('header')!
    expect(metadata).toHaveTextContent('교직원만')
    expect(metadata).toHaveTextContent('교직원 ·')
    expect(metadata).not.toHaveTextContent('관리자')
  })

  it('로그인 후 홈 대시보드로 이동한다', async () => {
    renderApp('/auth/login')
    expect(screen.getByRole('heading', { name: '다시 만나 반갑습니다' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /로그인/ }))
    expect(await screen.findByRole('heading', { name: /반갑습니다/ })).toBeInTheDocument()
    expect(screen.getByText('개인정보·데이터전략 최고위과정')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '더보기' }))
    expect(screen.getByRole('link', { name: '교직원 메뉴' })).toBeInTheDocument()
  })

  it('홈은 지난 수업을 건너뛰고 다음 수업과 예정 행사 상세로 연결한다', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-09-01T00:00:00+09:00'))
    try {
      sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
      renderApp('/app')
      expect(await screen.findByRole('link', { name: /글로벌 경제질서의 변화/ })).toHaveAttribute('href', '/app/classes/c2')
      expect(screen.queryByText('AI 시대의 경영전략과 리더십')).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: /리더를 위한 생성형 AI 실무 세미나/ })).toHaveAttribute('href', '/app/events/e2')
    } finally {
      now.mockRestore()
    }
  })

  it('알림 온보딩을 건너뛰면 재방문 때 숨기고 설정은 계속 제공한다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    const home = renderApp('/app')
    fireEvent.click(await screen.findByRole('button', { name: '나중에' }))
    expect(screen.queryByRole('heading', { name: /새 소식을 알림으로/ })).not.toBeInTheDocument()
    home.unmount()
    const revisit = renderApp('/app')
    expect(await screen.findByRole('heading', { name: /반갑습니다/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '나중에' })).not.toBeInTheDocument()
    revisit.unmount()
    renderApp('/app/settings/notifications')
    expect(await screen.findByRole('button', { name: '이 기기에서 알림 켜기' })).toBeInTheDocument()
  })

  it('푸시로 알림함을 연 뒤 로그인하면 알림함으로 돌아간다', async () => {
    renderApp('/app/notifications')
    fireEvent.click(await screen.findByRole('button', { name: /로그인/ }))
    expect(await screen.findByRole('heading', { name: '알림함' })).toBeInTheDocument()
  })

  it('회원 가입 후 바로 일반 회원으로 로그인한다', async () => {
    renderApp('/auth/login')
    fireEvent.click(screen.getByRole('link', { name: '회원 가입' }))
    expect(await screen.findByRole('heading', { name: '회원 가입' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('성'), { target: { value: '홍' } })
    fireEvent.change(screen.getByLabelText('이름'), { target: { value: '길동' } })
    fireEvent.change(screen.getByLabelText('기수'), { target: { value: '42' } })
    fireEvent.change(screen.getByLabelText('이메일'), { target: { value: 'new-member@example.com' } })
    fireEvent.change(screen.getByLabelText('직책'), { target: { value: '연구원' } })
    fireEvent.change(screen.getByLabelText('소속'), { target: { value: '새봄연구소' } })
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'safe-pass-1234' } })
    fireEvent.change(screen.getByLabelText('비밀번호 확인'), { target: { value: 'safe-pass-1234' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: /회원 가입/ }))
    await waitFor(() => expect(JSON.parse(sessionStorage.getItem('ku-executive-demo-session-v1') ?? '{}').role).toBe('member'))
  })

  it('내 정보에서 바로 로그아웃한다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/app/settings/profile')
    const buttons = await screen.findAllByRole('button', { name: '로그아웃' })
    fireEvent.click(buttons.find((button) => button.classList.contains('settings-logout-button'))!)
    expect(await screen.findByRole('heading', { name: '다시 만나 반갑습니다' })).toBeInTheDocument()
  })

  it('푸시 알림은 현재 상태에 맞는 동작 하나만 보여 준다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/app/settings/notifications')
    expect(await screen.findByRole('heading', { name: '이 기기의 알림이 꺼져 있어요' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '이 기기에서 알림 켜기' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '알림 끄기' })).not.toBeInTheDocument()
  })

  it('원우수첩 로고와 간결한 보안 설정을 보여 준다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/app/settings/security')
    const brand = await screen.findByRole('button', { name: '개인정보·데이터전략 최고위과정 원우수첩 홈으로 이동' })
    expect(brand).toHaveTextContent('개인정보·데이터전략 최고위과정 원우수첩')
    expect(brand.querySelector('img')).toHaveAttribute('src', '/brand/ku-handbook-shield.png')
    expect(screen.queryByText('2단계 인증')).not.toBeInTheDocument()
    expect(screen.queryByText('로그인 세션')).not.toBeInTheDocument()
  })

  it('이전 인증 주소와 기존 세션도 코드 입력 없이 홈을 연다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin', mfaRequired: true, mfaVerified: false }))
    renderApp('/auth/mfa')
    expect(await screen.findByRole('heading', { name: /반갑습니다/ })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: '인증번호' })).not.toBeInTheDocument()
  })

  it('달력에서 읽기 쉬운 이번 달 수업 목록을 함께 보여 준다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/app/classes')
    fireEvent.click(await screen.findByRole('button', { name: '달력' }))
    expect(screen.getByRole('heading', { name: '이번 달 수업' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /AI 시대의 경영전략과 리더십/ }).length).toBeGreaterThan(0)
    expect(document.querySelector('.calendar-grid .has-session')).toBeInTheDocument()
  })

  it('인증되지 않은 보호 경로는 로그인으로 보낸다', async () => {
    renderApp('/app/members')
    expect(await screen.findByRole('heading', { name: '다시 만나 반갑습니다' })).toBeInTheDocument()
  })

  it('공지 상세에서 필수 확인 상태를 저장한다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/app/notices/n1')
    const acknowledge = await screen.findByRole('button', { name: '확인했습니다' })
    fireEvent.click(acknowledge)
    expect(await screen.findByText('확인 완료')).toBeInTheDocument()
    await waitFor(() => expect(JSON.parse(localStorage.getItem('ku-executive-demo-state-v1')!).notices[0].acknowledged).toBe(true))
  })

  it('교직원은 공지 확인 인원과 회원 메뉴를 본다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/admin')
    expect(await screen.findByRole('heading', { name: '교직원 메뉴' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '공지 작성' })).toBeInTheDocument()
    expect(screen.getByText('확인 3/5명')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: '회원·권한 관리' })).toBeInTheDocument()
  })

  it('교직원은 공지 목록에서 바로 글을 쓴다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/app/notices')
    fireEvent.click(await screen.findByRole('link', { name: '공지 작성' }))
    expect(await screen.findByRole('heading', { name: '공지 작성' })).toBeInTheDocument()
  })

  it('비밀번호 재설정은 계정 존재 여부를 드러내지 않는 안내를 제공한다', async () => {
    renderApp('/auth/forgot-password')
    fireEvent.change(screen.getByRole('textbox', { name: '이메일 주소' }), { target: { value: 'unknown@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /재설정 링크 받기/ }))
    expect(await screen.findByRole('heading', { name: '이메일을 확인해 주세요' })).toBeInTheDocument()
    expect(screen.getByText(/등록된 계정이라면/)).toBeInTheDocument()
  })

  it('사용자가 데이터 처리 요청을 접수하고 이력을 확인한다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/app/settings/requests')
    fireEvent.change(await screen.findByRole('textbox', { name: '요청 내용' }), { target: { value: '연락처 처리 내역을 확인해 주세요.' } })
    fireEvent.click(screen.getByRole('button', { name: /요청 접수/ }))
    expect(await screen.findByText('연락처 처리 내역을 확인해 주세요.')).toBeInTheDocument()
    expect(screen.getByText('접수')).toBeInTheDocument()
  })

  it('행사 알림의 상세 경로에서 참석 상태를 변경한다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/app/events/e2')
    expect(await screen.findByRole('heading', { name: '리더를 위한 생성형 AI 실무 세미나' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '참석 신청' }))
    expect(await screen.findByRole('button', { name: '승인 대기 · 취소' })).toBeInTheDocument()
  })

  it('행사 작성자가 행사 글에서 신청을 승인한다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/app/events/e1')
    expect(await screen.findByRole('region', { name: '참석 신청 관리' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '최유진 참석 승인' }))
    expect((await screen.findAllByText('참석 확정')).length).toBeGreaterThan(0)
  })

  it('행사 작성자가 아니면 신청 관리가 보이지 않는다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm2', role: 'member' }))
    renderApp('/app/events/e1')
    expect(await screen.findByRole('heading', { name: '최고위과정 42기 개강 네트워킹 디너' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '참석 신청 관리' })).not.toBeInTheDocument()
  })

  it('교직원이 회원을 승인하고 정지·복구한다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/admin')
    fireEvent.click(await screen.findByRole('tab', { name: '회원·권한 관리' }))
    fireEvent.click(screen.getByRole('button', { name: '승인' }))
    expect(screen.getAllByText('활성').length).toBeGreaterThan(0)
    const suspendButtons = screen.getAllByRole('button', { name: '정지' })
    fireEvent.click(suspendButtons[0])
    const restore = await screen.findByRole('button', { name: '복구' })
    fireEvent.click(restore)
    expect(screen.getAllByRole('button', { name: '정지' }).length).toBeGreaterThan(0)
  })

  it('교직원이 일반 회원을 확인 후 탈퇴 처리한다', async () => {
    sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId: 'm1', role: 'super_admin' }))
    renderApp('/admin')
    fireEvent.click(await screen.findByRole('tab', { name: '회원·권한 관리' }))
    fireEvent.click(screen.getByRole('button', { name: '이도현 회원 탈퇴' }))
    expect(screen.getByRole('heading', { name: '회원 탈퇴' })).toBeInTheDocument()
    expect(screen.getAllByText('이도현').length).toBeGreaterThan(1)
    fireEvent.click(screen.getByRole('button', { name: '탈퇴 처리' }))
    expect(screen.queryByRole('button', { name: '이도현 회원 탈퇴' })).not.toBeInTheDocument()
  })
})
