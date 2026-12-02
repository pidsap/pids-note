# 원우수첩

고려대학교 개인정보·데이터전략 최고위과정 원우를 위한 모바일 PWA입니다. 운영 구성은 Vercel Pro의 정적 호스팅·Node.js 함수·Cron, Neon PostgreSQL, Vercel Blob 비공개 저장소, 카카오 로그인입니다. 운영 요청은 같은 도메인의 `/api/`로 보내며 서버가 세션과 권한을 확인합니다.

## 1,000명 운영 시 예상 요금

배포 담당자 1명을 기준으로 Vercel Pro 기본료는 월 20달러입니다. 원우 1,000명은 사이트 회원이므로 배포 좌석 비용이 붙지 않습니다. 현재 푸시 작업은 1분마다 실행되며 이 주기는 Pro에서 지원합니다. [Vercel Pro 요금](https://vercel.com/docs/plans/pro-plan) · [Cron 주기](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)

Vercel Marketplace에서 Neon을 신규 연결하면 DB 요금도 Vercel에서 관리할 수 있습니다. 운영에는 Neon Launch를 권장합니다. 1분마다 DB를 조회하면 5분 유휴 절전이 작동하기 어렵습니다. 30일 동안 0.25 CU로 계속 실행하면 180 CU-hours이며, 무료 한도 100 CU-hours를 넘습니다. Launch 단가로 DB 연산 약 19.08달러, Vercel 기본료와 합쳐 약 39.08달러입니다. DB 크기, 자동 확장, Blob, 전송량, 세금에 따라 실제 청구액은 달라집니다. [Neon 통합과 청구](https://vercel.com/marketplace/neon) · [Neon 요금](https://neon.com/pricing)

## 로컬 실행

Node.js 24에서 `npm ci`를 실행합니다. 화면만 확인할 때는 `npm run dev:demo`로 시작한 뒤 **http://127.0.0.1:4173**을 엽니다. 자동 입력된 데모 계정으로 로그인하면 브라우저에 저장되는 예시 데이터를 확인할 수 있습니다.

서버 연동은 `.env.example`을 참고해 `.env.local`에 개발용 연결값을 넣습니다. `APP_ORIGIN=http://127.0.0.1:4174`로 설정하고 카카오 앱에도 같은 주소의 `/api/auth/callback`을 등록합니다. 로컬 파일 저장을 테스트하려면 `LOCAL_MEDIA_DIR`에 웹에서 제공하지 않는 절대 경로를 지정합니다. `npm run db:migrate` 후 `npm run dev:server`로 실행합니다. 이 서버는 루프백 주소에서만 수신합니다.

## 배포 전 설정 순서

1. **DB와 파일 저장소**. Vercel 프로젝트에 Neon과 **Private** Vercel Blob 스토어를 연결합니다. 운영·검수 환경에는 별도 데이터베이스와 스토어를 사용합니다. 실제 회원 정보가 있는 DB를 Preview에 복제하지 않습니다. [Neon 통합](https://vercel.com/marketplace/neon) · [비공개 Blob](https://vercel.com/docs/vercel-blob/private-storage)
2. **데이터베이스 초기화**. 빈 DB에서 마이그레이션 전용 소유자 연결로 `npm run db:migrate`를 실행합니다. 마이그레이션은 잠금을 잡고 한 트랜잭션으로 적용하며 이미 적용한 파일의 체크섬을 검사합니다. Neon에 일반 로그인 역할을 만들고 소유자 연결로 `psql "$MIGRATION_DATABASE_URL" -v runtime_role=community_web -f db/runtime-grants.sql`을 실행합니다. 일반 역할은 SQL로 생성한 LOGIN 역할을 사용하고, 운영자 역할을 상속하지 않도록 합니다. 실제 역할명으로 바꾸고 이 역할의 pooled URL을 Vercel의 `DATABASE_URL`에 지정합니다. 데이터베이스는 `sslmode=verify-full`을 권장합니다. 이전 Supabase 스키마와 데모 시드는 이 명령의 적용 대상에서 제외됩니다.
3. **카카오 앱**. 기관 앱에서 카카오 로그인을 활성화하고 웹 플랫폼과 REST API Redirect URI에 운영 주소 및 `https://<운영 도메인>/api/auth/callback`을 등록합니다. `KAKAO_APP_ID`는 숫자 앱 ID, `KAKAO_CLIENT_ID`는 REST API 키, `KAKAO_CLIENT_SECRET`은 활성화한 로그인 Client Secret입니다. 로그인은 해당 앱에 발급된 서비스 사용자 번호만 읽습니다. [카카오 로그인 설정](https://developers.kakao.com/docs/ko/kakaologin/prerequisite)
4. **환경변수**. Vercel 환경별로 `.env.example`의 값을 설정합니다. `APP_ORIGIN`은 끝에 슬래시가 없는 고정 HTTPS 주소입니다. `npm run vapid:generate`로 푸시 키를 한 번 생성해 보관하고 `VAPID_SUBJECT`에는 운영자 이메일을 넣습니다. 브라우저에 넣는 키는 `VITE_VAPID_PUBLIC_KEY` 하나입니다. 작업 예약용 `CRON_SECRET`은 32자 이상으로 설정합니다.
5. **검수와 빌드**. 관리 단말의 검수용 환경값으로 `npm run preflight:live`를 실행합니다. 이 명령은 키 형식과 VAPID 쌍, DB 역할을 확인하고 무작위 시험 파일 하나로 Blob 쓰기·인증 읽기·익명 접근 차단·삭제를 검증합니다. 루트의 `vercel.json`이 설치·빌드 명령, HTML 경로, API 경로, 보안 헤더, 매분 실행되는 푸시 작업을 설정합니다. 빌드는 `npm run build:vercel`입니다.
6. **최초 관리자**. 카카오로 가입한 담당자의 이름·기수를 운영 명단과 대조하고 DB에서 회원 UUID를 확인합니다. 관리 단말에서 `npm run admin:bootstrap -- <회원 UUID>`를 실행합니다. 관리자 지정과 관리 단말에서의 PDF 등록은 관리 단말의 MIGRATION_DATABASE_URL을 사용합니다. Vercel Function에는 이 소유자 연결 문자열을 넣지 않습니다. 최초 관리자는 카카오로 다시 로그인하고 필수 동의를 마칩니다. 일반 회원은 카카오 로그인, 이름·기수 입력과 필수 동의를 마치면 바로 이용합니다. 관리자는 회원 메뉴에서 회원을 검색하고 정지·복구·탈퇴를 처리합니다.

운영진은 공개 전에 개인정보처리방침의 운영 주체·연락처·보유 기간과 학교 로고 사용 권한을 확인합니다. 기존 로고 자산의 출처는 [브랜드 안내](public/brand/README.md)에 있습니다. 복구를 위해 Neon의 백업 보존 기간과 별도의 Blob 복구 방식을 운영 기준에 맞게 설정합니다.

## GitHub Actions와 운영 배포

[배포 워크플로](.github/workflows/delivery.yml)는 PR과 `main`에서 **Build and size**와 **Browser and database**를 실행합니다. 기관 저장소의 `main` 보호 규칙에 두 검사를 필수로 지정합니다. CI는 임시 PostgreSQL, 임시 키, Chromium과 WebKit을 사용합니다. Vercel CLI 67.0.0으로 두 함수를 패키징한 뒤 설치 디렉터리에서 분리해 실행하고, 사진 함수에서는 실제 WebP 인코딩도 검사합니다.

| 기관 저장소 설정 | 등록할 값 |
| --- | --- |
| Repository variable | `ENABLE_PRODUCTION_DEPLOY=true`를 등록하면 검사를 통과한 `main`의 운영 배포를 활성화합니다. |
| `production` environment variables | `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, 운영 주소 `PRODUCTION_ORIGIN`에 기관 팀과 프로젝트 ID를 지정합니다. |
| `production` environment secrets | 기관 팀 배포 토큰 `VERCEL_TOKEN`. 후보 URL에 Deployment Protection을 적용했다면 해당 프로젝트의 `VERCEL_AUTOMATION_BYPASS_SECRET`도 등록합니다. |
| Vercel Production 환경 | 위의 배포 전 설정 순서에 따라 기관 DB 일반 역할, 비공개 Blob, 카카오와 푸시 환경변수를 설정합니다. |

1. 새 SQL이 있으면 관리 단말에서 `npm run db:migrate`와 `db/runtime-grants.sql`을 먼저 적용합니다. 운영 빌드는 읽기 권한으로 적용된 파일의 체크섬과 DB 역할을 확인하고 비공개 Blob의 쓰기·읽기·삭제를 시험합니다. 배포 전후 버전이 함께 동작하도록 DB 변경을 나누면 앱을 독립적으로 롤백할 수 있습니다.
2. 두 검사가 통과하면 Actions가 운영 환경 설정으로 후보를 빌드합니다. 후보 URL에서 로그인 HTML과 JS, 익명 세션, 명부 권한, 업로드 경로를 확인한 뒤 같은 후보를 운영 도메인에 연결합니다. 특정 시점에 하나의 배포만 승격하며 승격 직전에 최신 `main`인지 다시 확인합니다. Vercel 자체 Git 자동 배포는 꺼져 있습니다. [Vercel 배포와 승격](https://vercel.com/docs/cli/deploy)
3. 배포 실패 원인을 수정한 뒤 `main`에서 **CI and deployment → Run workflow**로 같은 검사를 다시 실행할 수 있습니다. 승격 후 서비스 복구가 필요하면 기관 프로젝트의 **Deployments → Instant Rollback**에서 직전 정상 운영 배포를 선택합니다. 이 작업은 서비스 트래픽을 되돌리며 DB 복구는 별도로 진행합니다. [Vercel 롤백](https://vercel.com/docs/instant-rollback)

`npm run check:size`는 빌드된 HTML과 정적 모듈 의존성을 따라 첫 JS·CSS의 gzip 크기와 요청 수를 계산합니다. 첫 화면 한도는 110 kB·5개, 정적 배포 전체 한도는 4.1 MB입니다. 일반 API 함수는 3 MB, 이미지 인코더가 필요한 업로드 함수는 25 MB를 한도로 검사합니다. 크기는 십진 바이트 기준입니다.

## 개인정보와 미디어 비용

- 로그인 상태는 서버에 해시로 저장한 임의 세션과 HttpOnly 쿠키로 관리합니다. HTTPS에서는 Secure와 `__Host-` 접두사를 사용합니다. 세션의 최대 수명은 7일입니다. 로그아웃·정지·탈퇴 처리 시 연결된 세션과 기기 구독을 폐기합니다. 민감한 관리 작업에는 최근 15분 이내의 카카오 로그인이 필요합니다.
- 일반 명부는 가입과 동의를 마친 모든 기수의 원우와 교직원 이름을 50명씩 반환합니다. 다른 기수에는 회원이 모든 기수에 공개하기로 선택한 항목만 추가로 표시합니다. 첫 화면과 목록에 다른 사람의 이메일·전화번호를 싣지 않습니다. 개별 프로필을 요청할 때 서버가 필드별 공개 설정을 적용합니다. 새 회원의 연락처 기본값은 비공개입니다.
- 브라우저가 사진을 먼저 WebP로 줄이고 서버가 형식·픽셀 수를 확인한 뒤 다시 인코딩합니다. EXIF와 원본 파일을 저장하지 않습니다. 앨범은 최장 변 1,440px, 목록용 미리보기와 프로필은 320px입니다. 사진당 미리보기를 포함한 저장 상한은 300,000바이트입니다. 앨범 열람 권한이 있는 회원은 저장된 큰 사진을 내려받을 수 있습니다. 한 번에 30장, 회원당 앨범 사진 40장, 앨범당 80장, 사이트 전체 사진은 500MB로 설정했습니다. 동시 업로드와 실패한 업로드의 예약분도 용량에 포함합니다. 사진 삭제 즉시 열람을 차단하고 예약 작업이 Blob을 정리합니다.
- 교직원은 수업 등록·수정 화면에서 형식에 관계없이 자료 1개(최대 10MB)를 첨부하거나 교체할 수 있습니다. 자료에는 수업과 같은 기수 공개 범위가 적용됩니다. 관리 단말에서 수업·공지에 PDF를 붙일 때는 `npm run attach:pdf -- <게시물 UUID> <로컬 PDF 경로>`를 사용합니다. 이 명령의 PDF 제한은 3MB이며 전체 첨부 공간은 100MB입니다. 파일은 권한 확인 후 다운로드로 제공합니다.
- 사진·PDF 읽기는 계정당 하루 30MB, 전체 하루 2GB에서 제한합니다. 실패한 저장소 읽기도 보수적으로 계산합니다. 실제 요금에는 함수 호출·DB·정적 트래픽이 함께 반영됩니다. Vercel의 사용량 알림도 설정하세요. [Vercel 지출 관리](https://vercel.com/docs/spend-management)
- 앱은 방문한 화면에 필요한 코드와 데이터를 읽습니다. HEIC 변환기는 HEIC 선택 시에만 받습니다. 서비스 워커는 공개 앱 파일을 캐시하고 개인 API 응답은 캐시 대상에서 제외합니다.

## 푸시와 홈 화면 설치

Android Chrome은 메뉴의 **앱 설치**, iOS 16.4 이상은 Safari의 **공유 → 홈 화면에 추가**를 사용합니다. 홈 화면 아이콘에서 로그인한 뒤 **내 정보 → 알림 → 켜기**를 누릅니다. **이 기기에 시험 알림 보내기**를 누르면 다음 발송 주기에 해당 기기로 일반 문구를 보냅니다. 잠금 화면에 글 제목·회원 이름·연락처를 표시하지 않습니다. 알림을 누르면 로그인 상태를 확인한 뒤 알림함을 엽니다. [WebKit의 홈 화면 웹 푸시 안내](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)

Cron은 만료된 구독·세션과 예약된 작업을 정리하고 대기 알림을 발송합니다. 실패한 발송은 최대 5회 시도합니다. 기기당 시험 발송은 분당 한 번입니다. 인증 쿠키 만료 후에는 다시 로그인하고 현재 기기의 알림을 켭니다.

## 검증

| 명령 | 확인 범위 |
| --- | --- |
| `npm test` | 화면 동작, 접근 경로, 서비스 워커 캐시와 구독 처리 |
| `npm run test:package` | Linux에서 Vercel CLI 67.0.0으로 격리 빌드, 일반 API·업로드 함수 크기와 독립 실행 확인 |
| `npm run test:ui` | 작은 화면과 200% 글자 확대, Chromium·WebKit, Chromium 접근성 검사 |
| `npm run test:integration` | 독립 PostgreSQL과 실제 HTTP 서버. 카카오 응답 대역, 즉시 가입·정지·관리자 권한, 명부·사진 접근, 업로드 경쟁, 행사·공지 |
| `npm run test:browser` | 로컬 운영용 번들에서 Chromium·WebKit으로 명부, 공지, JPEG·HEIC 업로드·삭제, 관리자 접근, 설치 안내 확인 |
| `npm run test:push:chrome` | Chrome 실제 구독으로 시험 알림·공지·행사 발송, 시스템 알림 표시와 알림함 글 이동·읽음 확인 |
| `npm run test:push:android` | USB 디버깅을 승인한 Android Chrome 한 대에 루프백 포트를 연결하고 기기에서 등록·표시까지 확인 |
| `npm audit` | 의존성 보안 공지 확인 |

UI 검사는 Playwright Chromium과 WebKit이 필요합니다. 통합 검사는 Linux 환경의 PostgreSQL 실행 파일(`pg_config`, `initdb`, `pg_ctl`), OpenSSL, curl을 사용합니다. 데스크톱 실수신 검사는 Google Chrome, Xvfb와 푸시 서비스로의 네트워크 연결이 필요합니다. 테스트 DB는 0700 임시 디렉터리의 Unix 소켓에서만 수신하며 종료 시 폐기합니다. Android 테스트는 이 임시 환경에서만 동작하고 Chrome의 알림 권한을 요청합니다.

교직원 가입 주소는 운영 사이트의 **관리 → 회원·권한 관리 → 교직원 가입 링크 복사**에서 확인합니다. 전체 링크는 여러 교직원이 계속 사용할 수 있으며, 카카오 인증과 필수 가입 절차를 마치면 교직원 관리 기능이 열립니다.
