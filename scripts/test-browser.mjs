import assert from 'node:assert/strict'
import sharp from 'sharp'
import { readFileSync } from 'node:fs'
import { chromium, webkit } from 'playwright'
import { database, transaction, token, digest } from '../server/db.mjs'
const origin = process.env.APP_ORIGIN
assert.equal(new URL(origin).hostname, '127.0.0.1')
assert.match(
  new URL(process.env.DATABASE_URL).searchParams.get('host') || '',
  /^\/tmp\/mba-neon-pg\.[A-Za-z0-9]+$/,
)
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
assert.equal(manifest.display, 'standalone')
for (const icon of manifest.icons) {
  const bytes = readFileSync('public' + icon.src.split('?')[0])
  assert.equal(bytes.readUInt32BE(16) + 'x' + bytes.readUInt32BE(20), icon.sizes)
}
let initial = token()
let grantTarget
let member
try {
  await transaction(async (db) => {
    const {
      rows: [m],
    } = await db.query('insert into members(kakao_subject) values($1) returning id', ['browser-' + token()])
    member = m.id
    const promoted = await db.query("insert into members(kakao_subject,name,cohort,status,consent) values($1,'권한 검수','AMP 999기','active','{}') returning id",['grant-'+token()])
    grantTarget=promoted.rows[0].id
    await db.query("insert into sessions(digest,member_id,expires_at) values($1,$2,now()+interval '1 hour')", [
      digest(initial),
      member,
    ])
  })
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch()
    try {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      })
      const signedOutContext = await browser.newContext({serviceWorkers:'block'})
      const entryPage = await signedOutContext.newPage()
      await entryPage.goto(origin + '/admin?write=1')
      await entryPage.waitForURL(origin + '/auth/login')
      await entryPage.getByRole('link', { name: '카카오로 로그인' }).waitFor()
      const legalChunk = '**/assets/LegalPage-*.js'
      await signedOutContext.route(legalChunk,route=>route.abort('failed'))
      await entryPage.goto(origin+'/legal/terms')
      await entryPage.getByRole('heading',{name:'화면을 열지 못했습니다'}).waitFor()
      await signedOutContext.unroute(legalChunk)
      await entryPage.getByRole('button',{name:'화면 다시 열기'}).click()
      await entryPage.getByRole('heading',{name:'서비스 이용약관',exact:true}).waitFor()
      assert.equal(new URL(entryPage.url()).pathname,'/legal/terms')
      await signedOutContext.close()
      const page = await context.newPage()
      const diagnostics = []
      page.on('console', (msg) => {
        if (msg.type() === 'error') diagnostics.push(msg.text().slice(0, 350))
      })
      const faults = []
      page.on('pageerror', (e) => faults.push(e.message))
      await context.addCookies([
        { name: 'session', value: initial, url: origin, httpOnly: true, sameSite: 'Lax' },
      ])
      if (engine === chromium) {
        const {rows:[link]} = await transaction(db=>db.query('select secret from staff_signup_link'))
        const inviteRoute = '**/api/staff-invite'
        await page.route(inviteRoute,route=>route.fulfill({status:503,json:{error:'일시적인 연결 오류'}}))
        await page.goto(origin + '/staff#'+link.secret)
        const retryInvitation = page.getByRole('button',{name:'가입 링크 다시 확인'})
        await retryInvitation.waitFor({timeout:4000})
        assert.equal(await page.getByRole('link',{name:'카카오로 로그인'}).count(),0)
        await page.unroute(inviteRoute)
        await retryInvitation.click()
        await page.waitForURL(origin + '/staff')
        await page.getByRole('heading',{name:'교직원 가입'}).waitFor()
        await page.getByLabel('성',{exact:true}).fill('가')
        await page.getByLabel('이름',{exact:true}).fill('예시')
        assert.equal(await page.locator('input[name=cohort]').count(),0)
        await page.getByLabel('소속',{exact:true}).fill('검수기관')
        await page.getByLabel('직책',{exact:true}).fill('조교')
        await page.getByRole('checkbox',{name:/이용약관 및 개인정보/}).check()
        await page.getByRole('button', { name: '다음 · 가입 동의', exact: true }).click()
        await page.getByRole('heading', { name: /이용 전 확인/ }).waitFor()
        await page.getByRole('button',{name:/나중에 계속하기/}).click()
        await page.getByRole('link',{name:'카카오로 로그인'}).waitFor()
        const resume = token()
        await transaction(db=>db.query("insert into sessions(digest,member_id,expires_at) values($1,$2,now()+interval '1 hour')",[digest(resume),member]))
        await context.addCookies([{name:'session',value:resume,url:origin,httpOnly:true,sameSite:'Lax'}])
        // Subsequent desktop checks use this same resumed sign-in.
        initial = resume
        await page.goto(origin+'/app')
        await page.waitForURL(origin+'/onboarding')
        const required = page.getByRole('group', { name: '필수 동의' })
        const master = required.getByRole('checkbox', { name: '필수 항목 모두 동의' })
        await required.getByRole('checkbox', { name: '서비스 이용약관' }).check()
        assert.ok(await master.evaluate(el => el.indeterminate))
        await master.check()
        assert.equal(await page.getByRole('group', { name: '선택 동의' }).locator(':checked').count(), 0)
        await page.route('**/api/onboard', async route => {
          const response = await route.fetch()
          assert.equal(response.status(), 200)
          await route.abort('failed')
        }, {times:1})
        const submitConsent = page.getByRole('button', { name: '동의하고 시작하기' })
        await submitConsent.click()
        await page.getByRole('alert').waitFor()
        await submitConsent.click()
        await page.getByRole('heading',{name:/반갑습니다/}).waitFor()
        await page.goto(origin + '/onboarding')
        await page.waitForURL(origin + '/app')
        await page.goto(origin + '/staff')
        await page.waitForURL(origin + '/app')
        await page.goto(origin + '/app/settings/profile')
        assert.equal(await page.getByLabel('담당 기수').inputValue(),'')
        await page.getByLabel('담당 기수').fill('999')
        await page.getByRole('button',{name:'저장하기'}).click()
        await page.getByText('변경사항을 저장했습니다.').waitFor()
      }
      await page.goto(origin + '/admin')
      await page.getByRole('heading',{name:'교직원 메뉴',exact:true}).waitFor()
      assert.equal(new URL(page.url()).pathname,'/admin')
      for (const [link, action] of [['사진앨범 관리','앨범 만들기'],['수업·일정 관리','수업 등록'],['행사·경조사 관리','소식 올리기']]) {
        await page.getByRole('tab',{name:link}).click()
        await page.getByRole('button',{name:action,exact:true}).waitFor()
        assert.equal(new URL(page.url()).pathname,'/admin')
        await page.goBack()
        await page.getByRole('tab',{name:'공지',selected:true}).waitFor()
      }
      await page.goto(origin+'/app')
      await page.getByRole('heading',{name:/반갑습니다/}).waitFor()
      await page.goto(origin + '/app/members')
      await page.getByRole('button',{name:'새로고침'}).click()
      const staffCard=page.getByRole('link', { name: /가예시/ })
      assert.match(await staffCard.innerText(), /교직원/)
      assert.equal(await staffCard.locator('.avatar').innerText(),'예시')
      const filter = page.getByRole('combobox', {name:'기수'})
      assert.equal(await filter.inputValue(),'')
      await filter.selectOption({label:'1기'})
      await staffCard.waitFor()
      await filter.selectOption('staff')
      await staffCard.waitFor()
      await page.getByRole('navigation',{name:'모바일 주 메뉴'}).getByRole('link',{name:'원우',exact:true}).click()
      await page.waitForFunction(()=>document.querySelector('.member-search-panel select')?.value==='')
      assert.equal(await filter.locator('option:checked').innerText(),'전체')
      await staffCard.click()
      await page.getByRole('heading', { name: '연락처' }).waitFor()
      if (engine === chromium) {
        await transaction((db) =>
          db.query(
            `insert into posts(kind,author,cohort,status,payload)
          values ('notice',$1,'AMP 999기','published',jsonb_build_object(
          'title','검수 공지','body','상세 본문 검수','category','일반','target','현재 기수',
          'publishedAt',now(),'requiresAck',true))`,
            [member],
          ),
        )
      }
      await page.goto(origin + '/app')
      const shell = await page.locator('.app-frame').elementHandle()
      await page.evaluate(() => {
        window.loadingFrames = 0
        const watch = () => {
          if (document.querySelector('.app-loading')) window.loadingFrames++
          window.navigationFrame = requestAnimationFrame(watch)
        }
        watch()
      })
      await page.evaluate(() => {
        const fetchNow = window.fetch.bind(window)
        window.fetch = async (input, init) => {
          if (String(input).startsWith('/api/view?')) {
            window.fetch = fetchNow
            await new Promise(resolve => setTimeout(resolve, 180))
          }
          return fetchNow(input, init)
        }
      })
      await page.getByRole('link', { name: /검수 공지/ }).click()
      await page
        .getByText('상세 본문 검수', { exact: true })
        .waitFor({ timeout: 5000 })
        .catch((e) => {
          throw new Error('홈에서 공지 상세 열기 실패: ' + (faults.join(', ') || e.name))
        })
      assert.ok(await shell.evaluate(el => el === document.querySelector('.app-frame')), 'navigation retained the shell')
      assert.equal(await page.evaluate(() => { cancelAnimationFrame(window.navigationFrame); return window.loadingFrames }), 0)
      if (engine === chromium) {
        await page.goto(origin + '/app/notices')
        await page.getByRole('button',{name:'미확인만'}).click()
        const unreadNotice=page.locator('.notice-row').filter({hasText:'검수 공지'})
        await unreadNotice.getByRole('button',{name:'확인했습니다'}).click()
        await unreadNotice.waitFor({state:'hidden'})
        await page.getByRole('button',{name:'미확인만'}).click()
      }
      await page.locator('.notice-title').getByText('확인 완료', { exact: true }).waitFor()
      await page.goto(origin + '/app/notices')
      await page.locator('.notice-title').filter({hasText:'검수 공지'}).getByText('확인 완료').waitFor()
      const { rows:[event] } = await transaction(db => db.query(
        "insert into posts(kind,author,cohort,status,payload) values('event',$1,'','published',$2) returning id",
        [grantTarget,{title:'참석 색상 '+engine.name(),category:'문화',host:'검수',date:'2031-04-09',time:'10:00',place:'강의실',description:'행사 안내'}],
      ))
      await page.goto(origin+'/app/events')
      const card = page.locator('.event-card').filter({hasText:'참석 색상 '+engine.name()})
      const initialAction = card.getByRole('button',{name:'참석 신청',exact:true})
      const before = await initialAction.evaluate(el => getComputedStyle(el).backgroundColor)
      let releaseJoin
      const held = new Promise(resolve => { releaseJoin = resolve })
      await page.route('**/api/join', async route => { await held; await route.continue() }, {times:1})
      await initialAction.click()
      const sending = card.getByRole('button',{name:'신청 중…'})
      try {
        assert.equal(await sending.evaluate(el => getComputedStyle(el).backgroundColor),'rgb(255, 227, 163)')
      } finally { releaseJoin() }
      const selected = card.getByRole('button',{name:'승인 대기 · 취소',pressed:true})
      await selected.waitFor()
      assert.equal(await selected.evaluate(el => getComputedStyle(el).backgroundColor),'rgb(255, 227, 163)')
      await page.goto(origin+'/app/events/'+event.id)
      await page.getByRole('button',{name:'승인 대기 · 취소',pressed:true}).click()
      const cancelled = page.getByRole('button',{name:'참석 신청',pressed:false,exact:true})
      await cancelled.waitFor()
      await page.reload()
      await cancelled.waitFor()
      await page.waitForFunction(color => getComputedStyle(document.querySelector('.participation-button')).backgroundColor === color,before)
      await page.goto(origin+'/admin?tab=events')
      await page.getByRole('link',{name:'참석 색상 '+engine.name()}).click()
      await page.reload()
      await page.getByRole('heading',{name:'참석 색상 '+engine.name(),exact:true}).waitFor()
      assert.equal(new URL(page.url()).pathname,'/admin')
      await page.getByRole('button',{name:'행사 목록'}).click()
      await page.getByRole('link',{name:'참석 색상 '+engine.name()}).waitFor()
      await transaction(async db => {
        for (const [title,start,end] of [['오후 달력 검수','15:00','16:00'],['오전 달력 검수','09:30','10:30']]) {
          await db.query("insert into posts(kind,author,cohort,status,payload) values('class',$1,'','scheduled',$2)",
            [member,{title:title+engine.name(),date:'2082-06-04',startsAt:start,endsAt:end,place:'검수 강의실'}])
        }
      })
      await page.goto(origin+'/app/classes?view=calendar&month=2082-06')
      const day = page.getByRole('button',{name:/^4\s*[24]개$/})
      await day.click()
      const agenda = page.getByRole('dialog',{name:/6월 4일.*수업/})
      await agenda.getByRole('link',{name:new RegExp('오후 달력 검수'+engine.name())}).waitFor()
      const dayRows = await agenda.getByRole('link').allTextContents()
      assert.match(dayRows[0],/09:30.*오전 달력 검수/)
      assert.match(dayRows.at(-1),/15:00.*오후 달력 검수/)
      await agenda.getByRole('link',{name:new RegExp('오후 달력 검수'+engine.name())}).click()
      await page.getByRole('heading',{name:'오후 달력 검수'+engine.name()}).waitFor()
      await page.getByRole('button',{name:'수업 일정',exact:true}).click()
      await agenda.waitFor()
      await agenda.getByRole('button',{name:'닫기'}).click()
      await page.getByRole('button',{name:'다음 달'}).click()
      await page.getByRole('heading',{name:'2082년 7월'}).waitFor()
      console.log('PASS', engine.name(),'same-day classes in time order, selection, return to date and change month')
      await page.goto(origin + '/app/settings/profile')
      await page.getByRole('heading',{name:'내 정보',exact:true}).waitFor()
      assert.equal(await page.getByRole('heading',{name:'기본 프로필',exact:true}).count(),0)
      assert.equal(await page.getByRole('link',{name:'명부 공개 범위 바꾸기'}).count(),0)
      await page.getByRole('link',{name:'공개',exact:true}).waitFor()
      const company = '검수 기관 ' + engine.name()
      await page.getByLabel('이름',{exact:true}).fill('지은')
      await page.getByLabel('담당 기수').fill('998')
      await page.getByLabel('소속',{exact:true}).fill(company)
      await page.getByRole('button', { name: '저장하기' }).click()
      await page.getByText('변경사항을 저장했습니다.').waitFor()
      await page.reload()
      await page.getByLabel('소속',{exact:true}).waitFor()
      assert.equal(await page.getByLabel('소속',{exact:true}).inputValue(), company)
      assert.equal(await page.getByLabel('담당 기수').inputValue(),'998')
      assert.equal(await page.locator('.profile-photo-setting .avatar').innerText(),'지은')
      await page.getByLabel('이름',{exact:true}).fill('예시')
      await page.getByLabel('담당 기수').fill('999')
      await page.getByRole('button',{name:'저장하기'}).click()
      await page.getByText('가예시',{exact:true}).waitFor()
      await page.getByText('변경사항을 저장했습니다.').waitFor()
      const portrait = await sharp({create:{width:480,height:1200,channels:3,background:'navy'}}).jpeg().toBuffer()
      await page.locator('.photo-change input[type=file]').setInputFiles({name:'세로.jpg',mimeType:'image/jpeg',buffer:portrait})
      await page.getByText('프로필 사진을 변경했습니다.').waitFor()
      let photoId
      for (const reload of [false,true]) {
        if (reload) await page.reload()
        for (const selector of ['.profile-photo-setting .avatar img','.profile-shortcut .avatar img']) {
          const image=page.locator(selector)
          await image.waitFor()
          const sides = await image.evaluate(async el=>{
            await el.decode()
            const outer=el.parentElement.getBoundingClientRect(),inner=el.getBoundingClientRect()
            return {outer:[outer.width,outer.height],inner:[inner.width,inner.height],fits:inner.top>=outer.top-.5 && inner.bottom<=outer.bottom+.5 && inner.left>=outer.left-.5 && inner.right<=outer.right+.5,
              cropped:getComputedStyle(el).objectFit==='cover' && getComputedStyle(el.parentElement).overflow==='hidden',
              rounded:getComputedStyle(el.parentElement).borderRadius,portrait:el.naturalHeight>el.naturalWidth}
          })
          assert.ok(sides.portrait && sides.cropped && sides.rounded==='50%' && sides.fits && Math.abs(sides.inner[0]-sides.inner[1])<1 && Math.abs(sides.outer[0]-sides.outer[1])<1,JSON.stringify(sides))
          photoId=(await image.getAttribute('src')).split('/').pop()
        }
      }
      const removedPortrait=await page.evaluate(async id=>(await fetch('/api/deletePhoto',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})})).status,photoId)
      assert.equal(removedPortrait,200)
      console.log('PASS',engine.name(),'portrait upload immediately and after reload is cropped to a circle in profile and top bar')
      await page.goto(origin + '/app/settings/requests')
      const description = engine.name() + ' 검수 요청'
      await page.getByLabel('요청 내용').fill(description)
      await page.getByRole('button', { name: '요청 접수' }).click()
      await page.getByText(description, { exact: true }).waitFor()
      await transaction((db) =>
        db.query("update requests set status='completed' where owner=$1 and description=$2", [
          member,
          description,
        ]),
      )
      await page.reload()
      const historyRow = page.locator('.request-history article').filter({ hasText: description })
      await historyRow.getByText('완료', { exact: true }).waitFor()
      if (engine === chromium)
        await transaction((db) =>
          db.query(
            `insert into posts(kind,author,cohort,status,payload)
        values ('album',$1,'AMP 999기','published','{"title":"QA 앨범","date":"2026-12-02","description":""}'),
               ('class',$1,'AMP 999기','scheduled','{"title":"QA 수업","date":"2030-01-02","startsAt":"09:00","endsAt":"10:30","place":"강의실","instructor":"교수","description":"내용"}')`,
            [member],
          ),
        )
      await page.goto(origin + '/app/classes')
      await page.getByRole('link', { name: /QA 수업/ }).click()
      await page.getByText('최고위과정 999기', { exact: true }).waitFor()
      await page.goto(origin+'/app')
      const featuredAlbum=page.locator('.dashboard-album').getByRole('link',{name:/QA 앨범/})
      await featuredAlbum.click()
      await page.getByRole('dialog',{name:'QA 앨범'}).getByRole('button',{name:'앨범 목록'}).click()
      await page.goto(origin + '/app/gallery')
      const albumList = page.getByRole('region',{name:'앨범 목록'})
      await albumList.getByRole('button',{name:/QA 앨범/}).waitFor()
      assert.deepEqual(await albumList.locator('.album-register-head span').allTextContents(),['번호','앨범 제목','사진 수'])
      assert.equal(await albumList.getByRole('button',{name:/공개 대상|전체 기수|999기/}).count(),0)
      await page.getByRole('button', { name: '사진 올리기', exact: true }).click()
      const modal = page.getByRole('dialog')
      const jpeg = await sharp({ create: { width: 800, height: 600, channels: 3, background: 'navy' } })
        .jpeg()
        .toBuffer()
      await modal.locator('input[type=file]').setInputFiles({name:'취소한사진.jpg',mimeType:'image/jpeg',buffer:jpeg})
      await modal.getByRole('button',{name:'닫기'}).click()
      await page.getByRole('button',{name:'사진 올리기',exact:true}).click()
      assert.equal(await modal.getByRole('button',{name:'올리기',exact:true}).isDisabled(),true)
      assert.equal(await modal.getByText('취소한사진.jpg').count(),0)
      await modal.locator('input[type=file]').setInputFiles([
        { name: 'test.jpg', mimeType: 'image/jpeg', buffer: jpeg },
        { name: 'test.heic', mimeType: 'image/heic', buffer: readFileSync('tests/fixtures/solid-blue.heic') },
      ])
      await modal.getByRole('button', { name: '올리기', exact: true }).click()
      await modal
        .locator('.upload-result')
        .waitFor({ timeout: 10000 })
        .catch(() => {
          throw new Error(
            'Gallery upload stalled: ' +
              JSON.stringify({ engine: engine.name(), messages: diagnostics, faults }),
          )
        })
      assert.match(await modal.locator('.upload-result').innerText(), /2장 업로드를 완료했습니다/)
      await modal.getByRole('button', { name: '닫기' }).click()
      await page.getByRole('button', { name: /QA 앨범/ }).click()
      const memberToken=token()
      await transaction(db=>db.query("insert into sessions(digest,member_id,expires_at) values($1,$2,now()+interval '1 hour')",[digest(memberToken),grantTarget]))
      const ordinary=await browser.newContext({viewport:{width:320,height:568},serviceWorkers:'block'})
      try {
        await ordinary.addCookies([{name:'session',value:memberToken,url:origin,httpOnly:true,sameSite:'Lax'}])
        const view=await ordinary.newPage()
        await view.goto(origin+'/app/gallery')
        await view.getByRole('button',{name:/QA 앨범/}).click()
        const photo=view.getByRole('dialog').locator('figure').first()
        await photo.getByText('올린 사람 가예시').waitFor()
        const action=photo.getByRole('link',{name:/사진 다운로드/})
        const [file]=await Promise.all([view.waitForEvent('download'),action.click()])
        assert.equal((await sharp(await file.path()).metadata()).format,'webp')
        assert.equal(await view.getByRole('dialog').getByRole('button',{name:'사진 관리'}).count(),0)
        await view.route('**/api/photo/*?download=1',r=>r.fulfill({status:429,json:{error:'오늘의 다운로드 한도에 도달했습니다.'}}))
        await action.click()
        await photo.getByRole('alert').filter({hasText:'오늘의 다운로드 한도에 도달했습니다.'}).waitFor()
      } finally { await ordinary.close() }
      for (const width of [320,1024]) {
        await page.setViewportSize({width,height:750})
        const bounds=await modal.locator('figure').first().boundingBox()
        assert.ok(bounds.width>=250 && bounds.width<=440)
      }
      await page.setViewportSize({width:390,height:844})
      const first = modal.getByRole('button', { name: '사진 크게 보기' }).first()
      await first.click()
      await page.waitForFunction(() =>
        [...document.querySelectorAll('figure img')].some(
          (img) => img.complete && img.naturalWidth > 0 && !img.src.includes('?size=preview'),
        ),
      )
      const downloadStarted = page.waitForEvent('download')
      await modal.getByRole('link',{name:/번째 사진 다운로드/}).first().click()
      const downloaded = await downloadStarted
      assert.match(downloaded.suggestedFilename(), /\.webp$/)
      assert.equal((await sharp(await downloaded.path()).metadata()).format,'webp')
      await modal.getByRole('button',{name:'앨범 목록'}).click()
      await page.goto(origin+'/admin?tab=albums')
      const albumRow=page.getByRole('article').filter({hasText:'QA 앨범'}).first()
      await albumRow.getByRole('button',{name:'수정',exact:true}).click()
      const albumEditor=page.getByRole('dialog',{name:'앨범 수정'})
      await albumEditor.getByRole('button',{name:'사진 관리'}).click()
      await albumEditor.getByRole('button',{name:'1번째 사진 선택',exact:true}).click()
      await albumEditor.getByRole('button',{name:'2번째 사진 선택',exact:true}).click()
      await albumEditor.getByRole('button',{name:'2장 삭제'}).click()
      const deletePhotos=page.getByRole('dialog',{name:'선택한 사진 삭제'})
      await deletePhotos.getByRole('button',{name:'취소'}).click()
      await albumEditor.getByRole('button',{name:'2장 삭제'}).click()
      await page.evaluate(() => {
        const original = window.fetch.bind(window)
        window.fetch = (input, init) => {
          if (input !== '/api/deleteAlbumPhotos') return original(input, init)
          window.fetch = original
          return Promise.resolve(Response.json({error:'다시 시도해 주세요.'}, {status:503}))
        }
      })
      await deletePhotos.getByRole('button',{name:'삭제하기'}).click()
      await deletePhotos.getByRole('alert').waitFor({timeout:5000}).catch(async reason => {
        throw new Error(reason.message + ' ' + await page.locator('dialog[open]').allInnerTexts() + ' ' + faults.join(','))
      })
      await deletePhotos.getByRole('button',{name:'삭제하기'}).click()
      await albumEditor.getByText('사진 2장을 삭제했습니다.').waitFor()
      await albumEditor.getByRole('button',{name:'닫기'}).click()
      await albumRow.getByText('사진 0장').waitFor()
      assert.equal(new URL(page.url()).pathname,'/admin')
      await page.goto(origin+'/app/gallery')
      await page.getByRole('button',{name:/QA 앨범/}).click()
      await modal.getByText('아직 사진이 없습니다.').waitFor()
      console.log('PASS', engine.name(), 'JPEG/HEIC upload, private thumbnail, original and deletion')
      if (engine === webkit) {
        await modal.getByRole('button', {name:'앨범 목록'}).click()
        await page.getByRole('button',{name:'사진 올리기',exact:true}).click()
        const batch=Array.from({length:31},(_,n)=>({name:'batch-'+n+'.jpg',mimeType:'image/jpeg',buffer:jpeg}))
        await modal.locator('input[type=file]').setInputFiles(batch)
        await modal.getByText('30장 선택',{exact:true}).waitFor()
        await modal.getByText('선택한 사진 중 앞의 30장을 올립니다.').waitFor()
        await modal.getByRole('button',{name:'올리기',exact:true}).click()
        await modal.getByText('30장 업로드를 완료했습니다.').waitFor({timeout:90000})
        await modal.getByRole('button',{name:'닫기'}).click()
        await page.getByRole('button',{name:/QA 앨범/}).click()
        await page.waitForFunction(()=>document.querySelectorAll('.album-contact-sheet button').length === 30)
        await modal.getByRole('button',{name:'30번째 사진 보기',exact:true}).click()
        await modal.getByRole('link',{name:'30번째 사진 다운로드'}).waitFor()
        await modal.getByRole('button',{name:'이전',exact:true}).click()
        await modal.getByRole('link',{name:'29번째 사진 다운로드'}).waitFor()
        await page.goBack()
        await page.locator('.album-register-row').first().waitFor()
        await page.goForward()
        await modal.getByRole('button',{name:'앨범 목록'}).waitFor()
        console.log('PASS 31 selected, 30 uploaded and 30 downloadable files in album')
      }
      if (engine === chromium) {
        await page.goto(origin + '/app/notifications')
        await page.evaluate(() => {
          window.permissionPrompts = 0
          window.testPermission = 'default'
          Object.defineProperty(Notification, 'permission', { configurable: true, get: () => window.testPermission })
          Notification.requestPermission = async () => {
            window.permissionPrompts++
            window.testPermission = 'denied'
            return 'denied'
          }
          window.dispatchEvent(new Event('focus'))
        })
        const enable = page.getByRole('button', {name:'이 기기에서 알림 켜기'})
        await enable.waitFor()
        assert.equal(await page.evaluate(() => window.permissionPrompts), 0)
        await enable.click()
        await page.getByRole('heading',{name:'알림이 차단되어 있어요'}).waitFor()
        await page.evaluate(() => { window.testPermission = 'default' })
        await page.getByRole('button', {name:'알림 상태 다시 확인'}).click()
        await enable.waitFor()
        assert.equal(await page.evaluate(() => window.permissionPrompts), 1)
        console.log('PASS inbox asks only on tap and recovers from denied permission without prompting again')
      }
      await page.goto(origin + '/install')
      await page.getByText('https://pidsap.vercel.app',{exact:true}).waitFor()
      assert.equal(await page.getByText('설치가 어려우신가요?').count(),0)
      assert.equal(await page.locator('a[href^="mailto:"]').count(),0)
      await page.getByRole('tab', { name: '아이폰' }).click()
      await page.getByRole('img',{name:/사파리 아이콘/}).waitFor()
      await page.getByRole('tab', { name: '안드로이드' }).click()
      await page.getByRole('img',{name:/크롬 아이콘/}).waitFor()
      await page.getByRole('link',{name:'원우수첩 홈'}).click()
      await page.waitForURL(origin+'/app')
      assert.deepEqual(faults, [])
      console.log(
        'PASS',
        engine.name(),
        'server-backed member navigation, install instructions, manifest/icon dimensions',
      )
    } finally {
      await browser.close()
    }
  }
  // An ordinary signed-in user can recover through the real invitation on desktop.
  const desktop = await chromium.launch()
  const proof = token()
  let returningId
  try {
    const invitation=await transaction(async db=>{
      const {rows:[m]}=await db.query("insert into members(kakao_subject,name,cohort,status,consent) values($1,'초대 검수','AMP 92기','active','{}') returning id", ['desktop-'+token()])
      returningId=m.id
      await db.query("insert into sessions(digest,member_id,expires_at) values($1,$2,now()+interval '1 hour')",[digest(proof),m.id])
      return (await db.query('select secret from staff_signup_link')).rows[0].secret
    })
    const context=await desktop.newContext({viewport:{width:1440,height:900}})
    await context.addCookies([{name:'session',value:proof,url:origin,httpOnly:true,sameSite:'Lax'}])
    const page=await context.newPage()
    // Exercise the ordinary member UI before applying the staff invitation.
    for (const [path, staffOnly] of [['notices','공지 작성'], ['classes','수업 등록'], ['gallery','앨범 만들기']]) {
      await page.goto(origin+'/app/'+path)
      await page.locator('main h1').waitFor()
      assert.equal(await page.getByRole('button',{name:staffOnly}).count(),0)
      assert.equal(await page.getByRole('link',{name:staffOnly}).count(),0)
    }
    await page.goto(origin+'/admin')
    await page.waitForURL(origin+'/app')
    const privacyView = url => url.pathname === '/api/view' && url.searchParams.get('path') === '/app/settings/privacy'
    await page.route(privacyView, route => route.fulfill({status:503,json:{error:'잠시 후 다시 시도해 주세요.'}}))
    await page.goto(origin+'/app/settings/privacy')
    const retry = page.getByRole('button',{name:'다시 시도',exact:true})
    await retry.waitFor()
    await page.unroute(privacyView)
    await retry.click()
    assert.equal(new URL(page.url()).pathname,'/app/settings/privacy')
    await page.getByLabel('소속과 직책 공개 범위').selectOption('hidden')
    await page.getByRole('button',{name:'저장',exact:true}).click()
    await page.getByText('변경사항을 저장했습니다.').waitFor()
    await page.reload()
    assert.equal(await page.getByLabel('소속과 직책 공개 범위').inputValue(),'hidden')
    await page.goto(origin+'/app/settings/notifications')
    for (const name of ['공지 알림','수업 알림','원우 소식 알림']) {
      const toggle=page.getByRole('switch',{name,exact:true})
      const original=await toggle.isChecked()
      await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/settings') && r.ok()),toggle.click()])
      await page.reload()
      assert.equal(await toggle.isChecked(),!original)
    }
    await transaction(db=>db.query("insert into inbox(owner,kind,title,body,href,seen,created_at) select $1,'system','검수','알림','/app',n>5,now() - (111-n)*interval '1 minute' from generate_series(1,110)n",[returningId]))
    await page.goto(origin+'/app/notifications')
    await page.getByRole('heading',{name:'읽지 않은 알림 5개'}).waitFor()
    await page.getByRole('button',{name:'모두 읽음'}).click()
    await page.getByRole('heading',{name:'읽지 않은 알림 0개'}).waitFor()
    await page.reload()
    await page.getByRole('button',{name:'알림함 · 읽지 않은 알림 0 건'}).waitFor()
    await page.goto(origin+'/app/events')
    await page.getByRole('button',{name:'소식 올리기'}).click()
    const editor=page.getByRole('dialog',{name:'원우 소식 등록'})
    await editor.getByLabel('제목').fill('원우 작성 검수')
    await editor.getByLabel('날짜').fill('2032-08-21')
    await editor.getByLabel('시간').fill('13:00')
    await editor.getByLabel('장소').fill('강의실')
    await editor.getByLabel('내용').fill('원우가 작성한 소식입니다.')
    await page.route('**/api/submitEvent',r=>r.fulfill({status:503,json:{error:'잠시 후 다시 시도해 주세요.'}}),{times:1})
    await editor.getByRole('button',{name:'게시',exact:true}).click()
    await editor.getByRole('alert').filter({hasText:'잠시 후 다시 시도해 주세요.'}).waitFor()
    assert.equal(await editor.getByLabel('제목').inputValue(),'원우 작성 검수')
    await editor.getByRole('button',{name:'게시',exact:true}).click()
    await page.getByRole('link',{name:'원우 작성 검수'}).click()
    await page.getByRole('heading',{name:'원우 작성 검수'}).waitFor()
    await page.reload()
    const [calendarFile]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'캘린더에 추가'}).click()])
    const calendarText=readFileSync(await calendarFile.path(),'utf8')
    assert.ok(calendarText.includes('DTSTART:20320821T040000Z') && calendarText.includes('SUMMARY:원우 작성 검수'))
    await page.goto(origin+'/app/settings/profile')
    await page.route('**/api/logout',r=>r.fulfill({status:503,json:{error:'로그아웃을 다시 시도해 주세요.'}}),{times:1})
    await page.getByRole('button',{name:'로그아웃',exact:true}).click()
    await page.locator('.global-error').getByText('로그아웃을 다시 시도해 주세요.').waitFor()
    assert.equal(new URL(page.url()).pathname,'/app/settings/profile')
    console.log('PASS ordinary member controls, settings persistence, unread count across inbox window, event retry and Korean calendar export, failed logout retains screen')
    await page.goto(origin+'/staff')
    await page.getByText('교직원에게 전달받은 가입 링크 전체를 열어 주세요.').waitFor()
    await page.goto(origin+'/staff#'+invitation)
    await page.getByRole('button',{name:'교직원으로 전환하기'}).click()
    await page.waitForURL(origin+'/admin')
    await page.getByRole('link',{name:'수업·일정 관리'}).click()
    await page.getByRole('button',{name:'수업 등록'}).click()
    await page.getByRole('dialog',{name:'수업 등록'}).getByRole('button',{name:'취소'}).click()
    await page.goto(origin+'/app/members')
    await page.getByRole('link',{name:/초대 검수/}).waitFor()
    await transaction(db=>db.query("update members set name='명부 수동갱신' where id=$1",[returningId]))
    await page.getByRole('button',{name:'새로고침'}).click()
    await page.getByRole('link',{name:/명부 수동갱신/}).waitFor()
    await page.clock.install()
    await page.reload()
    await page.getByRole('link',{name:/명부 수동갱신/}).waitFor()
    await transaction(db=>db.query("update members set name='명부 자동갱신' where id=$1",[returningId]))
    await page.clock.fastForward(31000)
    await page.getByRole('link',{name:/명부 자동갱신/}).waitFor()
    console.log('PASS desktop staff invite recovery, protected class editor, manual and automatic directory update')
  } finally {
    await desktop.close()
    if(returningId) await transaction(async db=>{
      await db.query('delete from audits where actor=$1',[returningId])
      await db.query('delete from posts where author=$1',[returningId])
      await db.query('delete from members where id=$1',[returningId])
    })
  }
  // This role change is restricted to the isolated test database.
  await transaction((db) => db.query("update members set role='super_admin' where id=$1", [member]))
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 } })
    await context.addCookies([
      { name: 'session', value: initial, url: origin, httpOnly: true, sameSite: 'Lax' },
    ])
    const page = await context.newPage()
    await page.goto(origin + '/admin?tab=members')
    assert.equal(await page.getByRole('tab', {name:'회원·권한 관리'}).getAttribute('aria-selected'),'true')
    const memberRow=page.locator('article').filter({hasText:'권한 검수'})
    await memberRow.getByRole('button',{name:'정지',exact:true}).click()
    await memberRow.getByRole('button',{name:'복구',exact:true}).click()
    await memberRow.getByRole('button',{name:/회원 탈퇴/}).click()
    const withdrawDialog=page.getByRole('dialog',{name:'회원 탈퇴'})
    await page.route('**/api/memberStatus',r=>r.fulfill({status:409,json:{error:'회원 상태를 다시 확인해 주세요.'}}),{times:1})
    await withdrawDialog.getByRole('button',{name:'탈퇴 처리'}).click()
    await withdrawDialog.getByRole('alert').filter({hasText:'회원 상태를 다시 확인해 주세요.'}).waitFor()
    await withdrawDialog.getByRole('button',{name:'취소'}).click()
    await memberRow.getByRole('button',{name:'교직원 권한 부여'}).click()
    await page.getByRole('dialog').getByRole('button',{name:'권한 부여',exact:true}).click()
    await memberRow.locator('.badge').filter({hasText:'교직원'}).waitFor()
    await page.getByRole('tab',{name:'공지'}).click()
    await page.getByRole('button', { name: '공지 작성' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('제목').fill('관리 화면 검수')
    await dialog.getByLabel('내용').fill('게시 후 수정할 공지입니다.')
    await page.route('**/api/saveNotice',r=>r.fulfill({status:503,json:{error:'공지 저장을 다시 시도해 주세요.'}}),{times:1})
    await dialog.getByRole('button',{name:'저장하기'}).click()
    await dialog.getByRole('alert').filter({hasText:'공지 저장을 다시 시도해 주세요.'}).waitFor()
    assert.equal(await dialog.getByLabel('내용').inputValue(),'게시 후 수정할 공지입니다.')
    await dialog.getByRole('button', { name: '저장하기' }).click()
    const row = page.locator('article').filter({ hasText: '관리 화면 검수' })
    await row.getByRole('button', { name: '수정' }).click()
    await dialog.getByLabel('내용').fill('수정 내용이 보입니다.')
    await dialog.getByRole('button', { name: '저장하기' }).click()
    await dialog.waitFor({ state: 'hidden' })
    await page.goto(origin + '/app/notices')
    await page.getByRole('link', { name: /관리 화면 검수/ }).click()
    await page.getByText('수정 내용이 보입니다.').waitFor()
    for (const [width, height] of [
      [360, 800],
      [768, 1024],
      [1024, 768],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    }
    await page.goto(origin + '/app/classes')
    await page.getByRole('button', { name: '수업 등록' }).click()
    await dialog.getByLabel('제목').fill('추가 수업 검수')
    await dialog.getByLabel('날짜').fill('2031-04-09')
    await dialog.getByLabel('시작').fill('10:00')
    await dialog.getByLabel('종료').fill('11:30')
    await dialog.getByLabel('장소').fill('검수 강의실')
    const fileInput = dialog.getByLabel('수업 자료 선택')
    await fileInput.setInputFiles({name:'큰자료.pdf',mimeType:'application/pdf',buffer:Buffer.alloc(10000001)})
    await dialog.getByRole('alert').filter({hasText:'10MB'}).waitFor()
    const classBytes = Buffer.alloc(10000000, 0x63)
    await fileInput.setInputFiles({name:'강의안.hwpx',mimeType:'application/octet-stream',buffer:classBytes})
    await dialog.getByRole('button', { name: '저장', exact: true }).click()
    await page.getByRole('link', { name: /추가 수업 검수/ }).click()
    await page.getByRole('heading', {name:'추가 수업 검수',exact:true}).waitFor()
    await page.locator('.class-facts').getByText('검수 강의실', { exact: true }).waitFor()
    await page.getByText('강의안.hwpx', {exact:true}).waitFor()
    const detailUrl=page.url()
    await page.route('**/api/attachment/*',r=>r.fulfill({status:429,json:{error:'오늘의 파일 열람 용량을 모두 사용했습니다. 내일 다시 시도해 주세요.'}}),{times:1})
    await page.getByRole('button',{name:'다운로드',exact:true}).click()
    await page.locator('.global-error').filter({hasText:'오늘의 파일 열람 용량'}).waitFor()
    assert.equal(page.url(),detailUrl)
    const [materialDownload] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button',{name:'다운로드',exact:true}).click(),
    ])
    assert.equal(materialDownload.suggestedFilename(),'강의안.hwpx')
    assert.deepEqual(readFileSync(await materialDownload.path()),classBytes)
    await page.getByRole('button',{name:'수업 수정'}).click()
    await dialog.getByText('현재 자료 · 강의안.hwpx').waitFor()
    await dialog.getByLabel('수업 상태').selectOption('changed')
    await dialog.getByRole('button',{name:'저장',exact:true}).click()
    await page.getByText('강의안.hwpx',{exact:true}).waitFor()
    await page.reload()
    await page.getByText('수업 일정이 변경되었습니다').waitFor()

    await page.goto(origin + '/app/gallery')
    await page.getByRole('button', { name: '앨범 만들기' }).click()
    await dialog.getByLabel('제목').fill('추가 앨범 검수')
    assert.equal(await dialog.getByLabel('날짜').count(),0)
    await dialog.getByRole('button', { name: '저장', exact: true }).click()
    await page.getByRole('button', { name: /추가 앨범 검수/ }).click()
    await dialog.getByRole('heading', { name: '추가 앨범 검수' }).waitFor()
    await dialog.getByRole('button',{name:'앨범 수정'}).click()
    const editor=page.getByRole('dialog',{name:'앨범 수정'})
    assert.equal(await editor.getByLabel('날짜').count(),0)
    await editor.getByLabel('제목').fill('앨범 변경 검수')
    await editor.getByLabel('공개 대상').selectOption({label:'2기'})
    await editor.getByRole('button',{name:'저장'}).click()
    await dialog.getByRole('heading',{name:'앨범 변경 검수',exact:true}).waitFor()
    await dialog.getByRole('button',{name:'앨범 목록'}).click()
    console.log('PASS admin class and album creation via UI and persisted detail pages')
    await page.goto(origin+'/admin?tab=classes')
    await page.getByRole('tab',{name:'수업·일정 관리',exact:true}).waitFor()
    await page.getByRole('tab',{name:'사진앨범 관리',exact:true}).click()
    await page.goBack()
    await page.waitForURL(origin+'/admin?tab=classes')
    for (const [tab,label,title] of [['classes','수업','추가 수업 검수'], ['albums','앨범','앨범 변경 검수'], ['notices','공지','관리 화면 검수']]) {
      await page.goto(origin+'/admin'+(tab==='notices'?'':'?tab='+tab))
      const activeTab=page.getByRole('tab',{name:({classes:'수업·일정 관리',albums:'사진앨범 관리'})[tab] ?? label,exact:true})
      assert.equal(await activeTab.getAttribute('aria-selected'),'true')
      const entry=page.getByRole('article').filter({hasText:title})
      await entry.getByRole('button',{name:'수정',exact:true}).click()
      const change=page.getByRole('dialog',{name:label+' 수정'})
      assert.equal(await change.getByLabel('제목').inputValue(),title)
      await change.getByLabel('제목').fill(title+' 변경')
      await change.getByRole('button',{name:tab==='notices'?'저장하기':'저장',exact:true}).click()
      await change.waitFor({state:'hidden'})
      await page.reload()
      const edited=page.getByRole('article').filter({hasText:title+' 변경'})
      await edited.getByRole('button',{name:'삭제',exact:true}).click()
      const confirm=page.getByRole('dialog',{name:label+' 삭제'})
      await confirm.getByText(title+' 변경',{exact:true}).waitFor()
      if (tab==='albums') await confirm.getByText('현재 사진 0장입니다.',{exact:false}).waitFor()
      if (tab==='classes') await confirm.getByText('첨부한 수업 자료도 함께 삭제됩니다.').waitFor()
      await confirm.getByRole('button',{name:'취소',exact:true}).click()
      await edited.getByRole('button',{name:'삭제',exact:true}).click()
      if (tab==='classes') {
        await page.route('**/api/deleteContent',r=>r.fulfill({status:503,json:{error:'수업을 삭제하지 못했습니다.'}}),{times:1})
        await confirm.getByRole('button',{name:'삭제하기'}).click()
        await confirm.getByRole('alert').filter({hasText:'수업을 삭제하지 못했습니다.'}).waitFor()
      }
      await confirm.getByRole('button',{name:'삭제하기'}).click()
      await edited.waitFor({state:'hidden'})
      await page.reload()
      await activeTab.waitFor()
      assert.equal(await edited.count(),0)
    }
    console.log('PASS staff quick edit/delete for notices, classes and albums; tab history, cancel, scoped error and retry')
    await page.goto(origin + '/app/settings/profile')
    await page.getByRole('button', { name: '로그아웃', exact: true }).click()
    await page.getByRole('link', { name: '카카오로 로그인' }).waitFor()
    await page.goBack()
    await page.getByRole('link', { name: '카카오로 로그인' }).waitFor()
    assert.equal(await page.evaluate(async () => (await fetch('/api/state')).status), 401)
    const leavingSession=token()
    await transaction(db=>db.query("insert into sessions(digest,member_id,expires_at) values($1,$2,now()+interval '1 hour')",[digest(leavingSession),grantTarget]))
    await context.addCookies([{name:'session',value:leavingSession,url:origin,httpOnly:true,sameSite:'Lax'}])
    await page.goto(origin+'/app/settings/profile')
    const leaveButton=page.getByRole('button',{name:'회원 탈퇴',exact:true})
    await leaveButton.click()
    const confirmation=page.getByRole('dialog',{name:'탈퇴하시겠습니까?'})
    await confirmation.getByRole('button',{name:'취소'}).click()
    assert.equal((await page.evaluate(async()=> (await (await fetch('/api/account')).json()).stage)),'ready')
    await leaveButton.click()
    await confirmation.getByRole('button',{name:'탈퇴하기',exact:true}).click()
    await page.getByRole('link',{name:'카카오로 로그인'}).waitFor()
    assert.equal(await page.evaluate(async()=> (await fetch('/api/state')).status),401)
    console.log('PASS cancellation retains membership; explicit confirmation withdraws the signed-in account')
    console.log(
      'PASS admin access without an authenticator, notice create/edit, four viewport sizes, logout and back navigation',
    )
  } finally {
    await browser.close()
  }
} finally {
  if (member)
    await transaction(async (db) => {
      await db.query('delete from audits where actor=any($1::uuid[])', [[member,grantTarget]])
      await db.query('delete from requests where owner=$1', [member])
      await db.query('delete from photos where owner=$1', [member])
      await db.query('delete from attachments where post_id in (select id from posts where author=$1)', [member])
      await db.query('delete from posts where author=any($1::uuid[])', [[member,grantTarget]])
      await db.query('delete from members where id=any($1::uuid[])', [[member,grantTarget]])
    })
  await database().end()
}
