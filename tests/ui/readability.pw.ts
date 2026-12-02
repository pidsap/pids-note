import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { seedState } from '../../src/data/seed'

const title = '최고위과정 원우 세미나 '.repeat(4) + 'InternationalExecutiveEducation'.repeat(2)
const token = 'ExecutiveEducationStrategy'.repeat(4)
const body = ('수업 및 행사 안내입니다. '.repeat(12) + token + '\n').repeat(8)
const filename = token + '_수업자료_최종.pdf'
const data = structuredClone(seedState)
Object.assign(data.members[0], { name: '김하늘가람'.repeat(5), company: token, position: title, bio: body, tags: [token, '장기경영전략'.repeat(8)], email: 'programme.'.repeat(5) + 'team@community.example.org' })
Object.assign(data.notices[0], { title, body, attachment: filename, author: data.members[0].name })
Object.assign(data.classes[0], { title, place: token, instructor: data.members[0].name, description: body, status: 'changed', material: { name: filename, size: '12 MB', type: 'PDF' } })
Object.assign(data.events[0], { title, place: token, host: token, description: body, createdBy: 'm1' })
Object.assign(data.albums[0], { title, cohort: 'AMP 42기', description: body, date: '2026-08-25' })
Object.assign(data.notifications[0], { title, body })
data.dataRequests[0].description = body.slice(0, 500)

type Screen = { route: string; state?: string; open?: (p: Page) => Promise<void> }
const click = (name: string) => (p: Page) => p.getByRole('button', { name, exact: true }).click()
const memberTab = (p: Page) => p.getByRole('tab', { name: '회원·권한 관리' }).click()
const screens: Screen[] = [
  ...['/auth/login', '/auth/register', '/auth/forgot-password', '/auth/update-password', '/auth/mfa',
    '/legal/privacy', '/legal/terms', '/install', '/onboarding', '/app', '/app/notices', '/app/notices/n1',
    '/app/classes', '/app/classes/c1', '/app/events', '/app/events/e1', '/app/gallery', '/app/members',
    '/app/members/m1', '/app/notifications', '/admin',
    ...['profile','privacy','security','notifications','requests'].map(s => '/app/settings/' + s)].map(route => ({ route })),
  { route: '/app', state: '알림 켜기 안내', open: click('알림 켜기') },
  { route: '/app/members', state: '검색 결과 없음', open: p => p.getByRole('textbox', { name: '원우 검색' }).fill('없는원우'.repeat(30)) },
  { route: '/auth/forgot-password', state: '재설정 안내', open: async p => {
    await p.getByLabel('이메일 주소').fill(data.members[0].email)
    await click('재설정 링크 받기')(p)
    await expect(p.getByRole('heading', { name: '이메일을 확인해 주세요' })).toBeVisible()
  } },
  { route: '/admin', state: '예약 시각 누락', open: async p => {
    await p.getByRole('button', { name: '수정' }).first().click()
    const dialog = p.getByRole('dialog')
    await dialog.getByLabel('상태').selectOption('scheduled')
    await dialog.getByRole('button', { name: '저장하기' }).click()
    await expect(dialog.getByRole('alert')).toHaveText('예약 게시 시각을 입력해 주세요.')
  } },
  { route: '/app', state: '더보기', open: click('더보기') },
  { route: '/install', state: '아이폰', open: p => p.getByRole('tab', { name: '아이폰' }).click() },
  { route: '/install', state: '안드로이드', open: p => p.getByRole('tab', { name: '안드로이드' }).click() },
  { route: '/app/classes', state: '달력', open: click('달력') },
  { route: '/app/events', state: '작성', open: async p => {
    await click('소식 올리기')(p)
    await p.locator('[name=title]').fill(title)
    await p.locator('textarea').fill(body)
  } },
  { route: '/app/gallery', state: '앨범 상세', open: p => p.locator('.album-register-row').first().click() },
  { route: '/app/gallery', state: '파일 선택', open: async p => {
    await click('사진 올리기')(p)
    await p.locator('input[type=file]').setInputFiles({ name: token + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('preview') })
  } },
  { route: '/admin', state: '공지 수정', open: p => p.getByRole('button', { name: '수정' }).first().click() },
  { route: '/admin', state: '수업 관리', open: p => p.getByRole('tab', {name:'수업·일정 관리',exact:true}).click() },
  { route: '/admin', state: '앨범 삭제 확인', open: async p => {
    await p.getByRole('tab',{name:'사진앨범 관리',exact:true}).click()
    await p.getByRole('button',{name:'삭제',exact:true}).first().click()
  } },
  { route: '/admin', state: '회원', open: memberTab },
  { route: '/app/settings/profile', state: '본인 탈퇴 확인', open: click('회원 탈퇴') },
  { route: '/admin', state: '권한 부여 확인', open: async p => {
    await memberTab(p)
    await p.getByRole('button',{name:'교직원 권한 부여',exact:true}).first().click()
  } },
  { route: '/admin', state: '탈퇴 확인', open: async p => {
    await memberTab(p)
    await p.getByRole('button', { name: /회원 탈퇴/ }).first().click()
  } },
]

// Inspect element bounds AND text fragments: overflow-x:clip on the shell
// would otherwise make a document.scrollWidth check pass with unreadable text.
function layoutProblems() {
  const root = document.querySelector('dialog[open]') ?? document.getElementById('root')!
  const left = (innerWidth - Math.min(innerWidth, 440)) / 2
  const right = innerWidth - left
  const problems = new Set<string>()
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    if (!(el instanceof HTMLElement) || el.closest('svg,option,script,style')) continue
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue
    const context = el.parentElement?.closest('[class]')
    const label = el.className || (context?.className ?? '') + ' ' + el.tagName
    if (r.left < left - 1 || r.right > right + 1) problems.add(label + ': outside shell')
    if (el.matches('.topbar,.topbar-actions,.bottom-nav,.section-header,.event-card footer,.form-actions,.member-row-actions,.auth-options,.push-actions,.calendar-card > header')) {
      const siblings = [...el.children].map(child => child.getBoundingClientRect()).filter(box => box.width && box.height)
      for (const [index, a] of siblings.entries()) {
        for (const b of siblings.slice(index + 1)) {
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) problems.add(label + ': overlapping controls')
        }
      }
    }
    if (el.matches('a[href],button,select,label.file-picker,label.switch') && getComputedStyle(el).display !== 'inline' &&
        (r.height < 43.9 || r.width < 43.9)) problems.add(label + ': small target ' + r.width.toFixed(1) + '×' + r.height.toFixed(1))
    if (el.matches('input,select,textarea')) continue // native fields scroll their value
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const line of range.getClientRects()) {
        if (!line.width || !line.height) continue
        if (line.left < left - 2 || line.right > right + 2) problems.add(label + ': text outside shell')
        for (let parent: Element | null = el; parent && parent !== root; parent = parent.parentElement) {
          const box = parent.getBoundingClientRect()
          const css = getComputedStyle(parent)
          if (['hidden','clip'].includes(css.overflowX) && (line.left < box.left - 2 || line.right > box.right + 2)) problems.add(label + ': clipped horizontally')
          if (['hidden','clip'].includes(css.overflowY) && (line.bottom > box.bottom + 3 || line.top < box.top - 3)) problems.add(label + ': clipped vertically')
        }
      }
    }
  }
  return [...problems]
}

async function visit(page: Page, route: string) {
  await page.clock.setFixedTime(new Date('2026-08-25T12:00:00+09:00'))
  await page.addInitScript(({ data, route }) => {
    if (!localStorage.getItem('ku-executive-demo-state-v1')) {
      localStorage.setItem('ku-executive-demo-state-v1', JSON.stringify(data))
    }
    if (route.startsWith('/app') || ['/admin','/onboarding','/auth/mfa'].includes(route)) {
      sessionStorage.setItem('ku-executive-demo-session-v1', JSON.stringify({ userId:'m1', role:'super_admin',  }))
    }
  }, { data, route })
  await page.setViewportSize({ width:390, height:844 })
  await page.goto(route)
  await page.locator('#root > :not(.app-loading)').first().waitFor()
  expect(new URL(page.url()).pathname).toBe(route === '/auth/mfa' ? '/app' : route)
}

for (const screen of screens) {
  test(screen.route + ' ' + (screen.state ?? ''), async ({ page, browserName }) => {
    await visit(page, screen.route)
    await screen.open?.(page)
    const fontCheck = await page.evaluate(async () => {
      const faces = await document.fonts.load('600 17px "Wonwoo UI Sans"', '원우수첩')
      const family = getComputedStyle(document.documentElement).fontFamily
      const elements = document.querySelectorAll<HTMLElement>('h1,h2,h3,p,label,a,button,input,textarea,select,time,small')
      return {
        loaded: faces.some(face => face.status === 'loaded'),
        mismatches: Array.from(elements).filter(el => el.getClientRects().length && getComputedStyle(el).fontFamily !== family)
          .map(el => el.tagName + '.' + el.className),
      }
    })
    expect.soft(fontCheck, 'shared Korean UI font').toEqual({ loaded: true, mismatches: [] })
    if (browserName === 'chromium') {
      const { violations } = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
      expect.soft(violations.flatMap(v => v.nodes.map(n => v.id + ' ' + n.target.join(' '))), 'automated accessibility').toEqual([])
    }
    for (const [width, scale] of [[320,100],[375,100],[390,100],[414,100],[768,100],[320,200],[1440,200]]) {
      await page.setViewportSize({ width, height:844 })
      await page.evaluate(scale => document.documentElement.style.fontSize = scale + '%', scale)
      await expect(page.locator('html')).toHaveCSS('font-size', (scale * 0.16) + 'px')
      await expect.soft.poll(() => page.evaluate(layoutProblems), {
        message: width + 'px at ' + scale + '%',
        timeout: 2000,
      }).toEqual([])
    }
  })
}

test('긴 공지 작성 후 상세 화면에서 전문 읽기', async ({ page }) => {
  await visit(page, '/admin')
  await page.setViewportSize({ width: 320, height: 700 })
  await page.evaluate(() => document.documentElement.style.fontSize = '200%')
  const heading = '신규 공지 ' + title
  await click('공지 작성')(page)
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('제목').fill(heading)
  await dialog.getByLabel('내용', { exact: true }).fill(body)
  await dialog.getByRole('button', { name: '저장하기' }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole('navigation', { name: '모바일 주 메뉴' }).getByRole('link', { name: '공지' }).click()
  await page.locator('.notice-row').filter({ hasText: heading }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
  expect(await page.locator('.detail-body p').allTextContents()).toEqual(body.split('\n'))
  expect(await page.evaluate(layoutProblems)).toEqual([])
})

test('키보드로 사진 선택에 접근하고 창을 닫으면 원래 버튼으로 복귀', async ({ page }) => {
  await visit(page, '/app/gallery')
  const trigger = page.getByRole('button', { name: '사진 올리기' })
  await trigger.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  const field = dialog.getByLabel('파일 선택')
  await dialog.getByLabel('앨범 선택').focus()
  await page.keyboard.press('Tab')
  await expect(field).toBeFocused()
  await field.setInputFiles({ name: token + '.png', mimeType: 'image/png', buffer: Buffer.from('preview') })
  await expect(dialog.locator('.selected-files')).toContainText(token + '.png')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

test('글자 확대 시 수업 장소와 시간도 두 배로 확대', async ({ page }) => {
  await visit(page, '/app/classes/c1')
  const value = page.locator('.class-facts dd').first()
  const normal = await value.evaluate(el => parseFloat(getComputedStyle(el).fontSize))
  expect(normal).toBeGreaterThanOrEqual(24)
  await page.evaluate(() => document.documentElement.style.fontSize = '200%')
  await expect(value).toHaveCSS('font-size', (2 * normal) + 'px')
})

test('카드 제목·본문·보조 글·버튼은 화면 간 같은 크기로 표시', async ({ page }) => {
  for (const [route, selector, token] of [
    ['/app/gallery', '.album-register-row .album-title', '--type-section'],
    ['/app/events', '.event-title-link h2', '--type-section'],
    ['/app/members', '.member-identity h2', '--type-section'],
    ['/app/settings/privacy', '.settings-panel h2', '--type-section'],
    ['/app/settings/profile', 'textarea[name=bio]', '--type-body'],
    ['/app/notifications', '.device-alert-panel p', '--type-body'],
    ['/app/notifications', '.notification-row small', '--type-caption'],
    ['/app/notifications', '.device-alert-actions button', '--type-action'],
  ]) {
    await visit(page, route)
    const size = await page.locator(selector).first().evaluate((el, variable) => {
      const measure = document.createElement('span')
      measure.style.fontSize = 'var(' + variable + ')'
      document.body.append(measure)
      const expected = getComputedStyle(measure).fontSize
      measure.remove()
      return { actual: getComputedStyle(el).fontSize, expected }
    }, token)
    expect(size.actual, route + ' ' + selector).toBe(size.expected)
  }
})

test('홈과 하단 메뉴에서 큰 버튼으로 수업과 원우소식 열기', async ({ page }) => {
  await visit(page, '/app')
  const nav = page.getByRole('navigation', { name: '모바일 주 메뉴' })
  const shortcuts = page.getByRole('region', { name: '빠른 메뉴' })
  for (const scale of [100, 200]) {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.evaluate(scale => document.documentElement.style.fontSize = scale + '%', scale)
    for (const [group, columns, minHeight] of [[nav, 3, 54], [shortcuts, 2, 68]] as const) {
      const boxes = await group.locator('a,button').evaluateAll(controls => controls.map(control => {
        const { top, width, height } = control.getBoundingClientRect()
        return { top, width, height }
      }))
      expect(boxes.length).toBe(columns * 2)
      expect(new Set(boxes.map(r => r.top)).size).toBe(2)
      expect(boxes.every(r => r.width >= 90 && r.height >= minHeight)).toBe(true)
    }
    await expect.poll(() => page.evaluate(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })
      const content = document.querySelector('.dashboard-page > :last-child')!.getBoundingClientRect()
      return content.bottom - document.querySelector('.bottom-nav')!.getBoundingClientRect().top
    })).toBeLessThanOrEqual(1)

  }
  await nav.getByRole('link', { name: '수업', exact: true }).click()
  await expect(page).toHaveURL(/\/app\/classes$/)
  await expect(nav.getByRole('link', { name: '수업' })).toHaveAttribute('aria-current', 'page')
  await expect(nav.locator('a,button')).toHaveText(['홈','공지','수업','원우소식','원우','더보기'])
  await nav.getByRole('link', { name: '원우소식' }).click()
  await expect(page).toHaveURL(/\/app\/events$/)
  await expect(page.getByRole('heading', { name: '원우 소식', exact: true })).toBeVisible()
  await nav.getByRole('button', {name:'더보기'}).click()
  const more = page.getByRole('dialog', {name:'더보기'})
  for (const label of ['사진앨범','알림함','내정보','앱설치안내']) {
    await expect(more.getByRole('link', {name:label,exact:true})).toBeVisible()
  }
})
