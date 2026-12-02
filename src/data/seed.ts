import type { AppState } from '../types'

export const seedState: AppState = {
  members: [
    {
      id: 'm1', name: '김서연', cohort: '최고위과정 42기', company: '한빛전략연구소', position: '대표', phone: '010-0000-0001', email: 'seoyeon.kim@example.com',
      bio: '조직과 브랜드의 지속 가능한 성장을 연구합니다. 서로의 경험이 새로운 연결이 되길 바랍니다.', tags: ['브랜드전략', '조직문화', 'ESG'], role: 'super_admin', status: 'active', joinedAt: '2026-03-02', privacy: { phone: 'members', email: 'members', company: 'members' }, initials: '김서', accent: '#7c121b',
    },
    {
      id: 'm2', name: '이도현', cohort: '최고위과정 42기', company: '도현테크', position: 'CEO', phone: '010-0000-0002', email: 'dohyun.lee@example.com',
      bio: '산업용 AI와 스마트 팩토리 솔루션을 만들고 있습니다.', tags: ['AI', '제조혁신', '투자'], role: 'member', status: 'active', joinedAt: '2026-03-02', privacy: { phone: 'members', email: 'members', company: 'members' }, initials: '이도', accent: '#335c67',
    },
    {
      id: 'm3', name: '박지민', cohort: '최고위과정 41기', company: '아우름파트너스', position: '파트너 변호사', phone: '010-0000-0003', email: 'jimin.park@example.com',
      bio: '기업 자문과 기술 규제를 담당합니다.', tags: ['법률', '스타트업', '컴플라이언스'], role: 'member', status: 'active', joinedAt: '2025-03-04', privacy: { phone: 'admins', email: 'members', company: 'members' }, initials: '박지', accent: '#86615c',
    },
    {
      id: 'm4', name: '최유진', cohort: '최고위과정 42기', company: '마루바이오', position: '연구소장', phone: '010-0000-0004', email: 'yujin.choi@example.com',
      bio: '바이오 헬스케어 연구개발과 사업화를 연결합니다.', tags: ['바이오', 'R&D', '헬스케어'], role: 'member', status: 'active', joinedAt: '2026-03-02', privacy: { phone: 'hidden', email: 'members', company: 'members' }, initials: '최유', accent: '#5c6f68',
    },
    {
      id: 'm5', name: '정민호', cohort: '최고위과정 40기', company: '정담건축', position: '대표건축사', phone: '010-0000-0005', email: 'minho.jung@example.com',
      bio: '도시와 사람을 잇는 공간을 설계합니다.', tags: ['건축', '도시', '부동산'], role: 'member', status: 'alumni', joinedAt: '2024-03-05', privacy: { phone: 'members', email: 'admins', company: 'members' }, initials: '정민', accent: '#9b7653',
    },
    {
      id: 'm6', name: '윤하늘', cohort: '최고위과정 42기', company: '노을컬렉티브', position: '디렉터', phone: '010-0000-0006', email: 'haneul.yoon@example.com',
      bio: '문화 콘텐츠와 지역 프로젝트를 기획합니다.', tags: ['문화기획', '콘텐츠', '지역혁신'], role: 'member', status: 'pending', joinedAt: '2026-08-18', privacy: { phone: 'hidden', email: 'admins', company: 'members' }, initials: '윤하', accent: '#a26769',
    },
  ],
  notices: [
    { id: 'n1', title: '2026년 2학기 개강 및 오리엔테이션 안내', body: '새 학기 첫 수업과 오리엔테이션 일정을 안내드립니다. 8월 27일 목요일 오후 6시 30분, 고려대학교 LG-POSCO경영관 6층 안영일홀에서 진행합니다.', category: '긴급', author: '교직원', publishedAt: '2026-08-18T10:00:00+09:00', isPinned: true, requiresAck: true, attachment: '2026-2학기_강의일정.pdf', target: '전체 원우', read: false, acknowledged: false, acknowledgedCount: 3, acknowledgementTargetCount: 5 },
    { id: 'n2', title: '원우 프로필 정보 업데이트 요청', body: '원우수첩 제작을 위해 회사, 직책, 연락처 공개 범위를 확인해 주세요. 내 정보에서 항목별 공개 여부를 직접 변경할 수 있습니다.', category: '일반', author: '운영팀', publishedAt: '2026-08-16T14:20:00+09:00', isPinned: false, requiresAck: false, target: '최고위과정 42기', read: true, acknowledged: false },
    { id: 'n3', title: '8월 특별강연 연사 및 주제 안내', body: '디지털 전환과 리더십을 주제로 특별강연을 준비했습니다. 강연 후 네트워킹 리셉션이 이어집니다.', category: '학사', author: '학사운영팀', publishedAt: '2026-08-14T09:30:00+09:00', isPinned: false, requiresAck: false, attachment: '특별강연_연사소개.pdf', target: '전체 원우', read: true, acknowledged: false },
    { id: 'n4', title: '가을 교우 친선 골프대회 참가 접수', body: '9월 18일 진행하는 친선 골프대회 참가자를 모집합니다. 행사 메뉴에서 신청해 주세요.', category: '행사', author: '총교우회', publishedAt: '2026-08-12T16:00:00+09:00', isPinned: false, requiresAck: false, target: '전체 원우', read: false, acknowledged: false },
  ],
  classes: [
    { id: 'c1', title: 'AI 시대의 경영전략과 리더십', date: '2026-08-27', startsAt: '18:30', endsAt: '21:20', place: 'LG-POSCO경영관 6층 안영일홀', instructor: '김태훈 교수', status: 'scheduled', description: 'AI 기술이 산업 구조와 경영 의사결정에 미치는 영향을 살펴보고, 리더가 준비해야 할 실행 전략을 논의합니다.', material: { name: '01_AI시대_경영전략.pdf', size: '8.4 MB', type: 'PDF' } },
    { id: 'c2', title: '글로벌 경제질서의 변화', date: '2026-09-03', startsAt: '18:30', endsAt: '21:20', place: '백주년기념삼성관 국제원격회의실', instructor: '오세진 교수', status: 'changed', description: '지정학적 변화와 글로벌 공급망 재편이 한국 기업에 주는 시사점을 다룹니다.' },
    { id: 'c3', title: '브랜드 자산과 고객경험', date: '2026-09-10', startsAt: '18:30', endsAt: '21:20', place: 'LG-POSCO경영관 4층 SUPEX HALL', instructor: '정은주 교수', status: 'scheduled', description: '브랜드 자산을 장기적인 기업 가치로 전환하는 고객 경험 설계를 학습합니다.' },
    { id: 'c4', title: '기업가정신과 혁신 조직', date: '2026-09-17', startsAt: '18:30', endsAt: '21:20', place: 'LG-POSCO경영관 6층 안영일홀', instructor: '한경수 교수', status: 'scheduled', description: '사내 혁신을 지속시키는 조직 구조와 리더십 사례를 살펴봅니다.' },
  ],
  events: [
    { id: 'e1', title: '최고위과정 42기 개강 네트워킹 디너', host: '최고위과정 42기 원우회', date: '2026-08-27', time: '21:30', place: '고려대학교 교우회관', description: '첫 수업 후 서로를 알아가는 가벼운 네트워킹 자리입니다.', category: '네트워킹', status: 'published', attendees: 34, capacity: 60, createdBy: 'm1' },
    { id: 'e2', title: '리더를 위한 생성형 AI 실무 세미나', host: '이도현 원우', date: '2026-09-05', time: '14:00', place: '도현테크 컨퍼런스룸', description: '경영진 관점에서 생성형 AI를 안전하고 실용적으로 도입하는 방법을 공유합니다.', category: '세미나', status: 'published', attendees: 18, capacity: 30, createdBy: 'm2' },
    { id: 'e3', title: '가을밤 국악 공연 초청', host: '윤하늘 원우', date: '2026-09-12', time: '19:30', place: '국립극장 달오름극장', description: '원우와 가족을 위한 국악 공연 초청 행사입니다.', category: '문화', status: 'published', attendees: 0, capacity: 40, createdBy: 'm6' },
    { id: 'e4', title: '2026 교우 친선 골프대회', host: '고려대학교 총교우회', date: '2026-09-18', time: '07:00', place: '레이크사이드 CC', description: '기수와 과정을 넘어 함께하는 교우 친선 골프대회입니다.', category: '네트워킹', status: 'published', attendees: 72, capacity: 120, createdBy: 'm3' },
  ],
  eventParticipationRequests: [
    { eventId: 'e1', userId: 'm4', status: 'pending_review', requestedAt: '2026-08-19T14:20:00+09:00' },
  ],
  notifications: [
    { id: 'p1', type: 'notice', title: '필수 확인 공지가 등록되었습니다', body: '2026년 2학기 개강 및 오리엔테이션 안내', createdAt: '2026-08-18T10:00:00+09:00', read: false, href: '/app/notices/n1' },
    { id: 'p2', type: 'class', title: '수업 장소가 변경되었습니다', body: '글로벌 경제질서의 변화 수업 장소를 확인해 주세요.', createdAt: '2026-08-18T08:20:00+09:00', read: false, href: '/app/classes/c2' },
    { id: 'p3', type: 'event', title: '새 원우 행사가 게시되었습니다', body: '리더를 위한 생성형 AI 실무 세미나', createdAt: '2026-08-16T15:30:00+09:00', read: true, href: '/app/events/e2' },
    { id: 'p4', type: 'account', title: '프로필 공개 범위를 확인해 주세요', body: '연락처 공개 설정은 언제든 변경할 수 있습니다.', createdAt: '2026-08-15T11:00:00+09:00', read: true, href: '/app/settings/privacy' },
  ],
  albums: [
    { id: 'a1', title: '2026 최고위과정 입학식', date: '2026-03-05', cohort: '최고위과정 42기', cover: '/demo/entrance.jpg', count: 48, description: '새로운 여정의 시작, 최고위과정 42기 입학식 기록입니다.' },
    { id: 'a2', title: '봄 학기 워크숍', date: '2026-05-16', cohort: '최고위과정 42기', cover: '/demo/workshop.jpg', count: 76, description: '팀 프로젝트와 야외 네트워킹으로 함께한 봄 워크숍입니다.' },
    { id: 'a3', title: '해외 산업시찰 · 싱가포르', date: '2026-06-22', cohort: '최고위과정 42기', cover: '/demo/singapore.jpg', count: 124, description: '싱가포르 혁신 기업과 기관을 방문한 산업시찰 기록입니다.' },
    { id: 'a4', title: '상반기 종강연', date: '2026-07-02', cohort: '전체', cover: '/demo/closing.jpg', count: 63, description: '한 학기를 마무리하며 함께한 종강연 사진입니다.' },
  ],
  audits: [
    { id: 'l1', actor: '김서연', action: '회원 승인', target: '최고위과정 42기 · 2명', createdAt: '2026-08-19T09:32:00+09:00', level: 'info' },
    { id: 'l2', actor: '박지민', action: '공지 수정', target: '2026년 2학기 개강 안내', createdAt: '2026-08-18T17:11:00+09:00', level: 'info' },
    { id: 'l3', actor: '김서연', action: '회원 권한 변경', target: '박지민 · 교직원', createdAt: '2026-08-17T14:04:00+09:00', level: 'warning' },
    { id: 'l4', actor: '시스템', action: '푸시 구독 비활성화', target: '만료 구독 3건', createdAt: '2026-08-16T03:00:00+09:00', level: 'info' },
  ],
  dataRequests: [
    { id: 'r1', requestType: 'correction', description: '기수 표기 확인 요청', status: 'completed', createdAt: '2026-07-21T11:20:00+09:00' },
  ],
  settings: {
    serviceName: '원우수첩',
    noticePush: true,
    classPush: true,
    eventPush: true,
  },
}
