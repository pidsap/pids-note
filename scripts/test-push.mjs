// Run only against the project's disposable, Unix-socket PostgreSQL test instance.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { database, transaction, digest, token } from '../server/db.mjs'

const origin = process.env.APP_ORIGIN
assert.equal(new URL(origin).hostname, '127.0.0.1')
assert.match(
  new URL(process.env.DATABASE_URL).searchParams.get('host') || '',
  /^\/tmp\/mba-neon-pg\.[a-zA-Z0-9]+$/,
)
const profile = await mkdtemp(join(tmpdir(), 'mba-chrome-push-'))
const session = token()
const android = process.argv.includes('--android')
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', timeout: 10000 }).trim()
let publisher, browser, member, deviceBrowser, devicePage, forwardPort, reversePort
try {
  await transaction(async (db) => {
    const {
      rows: [m],
    } = await db.query(
      "insert into members(kakao_subject,name,cohort,status,consent) values ($1,'푸시 검수','검수','active','{}') returning id",
      ['test-' + token()],
    )
    member = m.id
    await db.query("insert into sessions(digest,member_id,expires_at) values($1,$2,now()+interval '1 hour')", [
      digest(session),
      member,
    ])
  })
  if (android) {
    assert.equal(adb('get-state'), 'device', 'Connect and authorize one Android device')
    const port = new URL(origin).port
    adb('reverse', '--no-rebind', 'tcp:' + port, 'tcp:' + port)
    reversePort = port
    adb(
      'shell',
      'am',
      'start',
      '-a',
      'android.intent.action.VIEW',
      '-d',
      origin + '/install',
      '-p',
      'com.android.chrome',
    )
    forwardPort = adb('forward', 'tcp:0', 'localabstract:chrome_devtools_remote')
    deviceBrowser = await chromium.connectOverCDP('http://127.0.0.1:' + forwardPort, { timeout: 15000 })
    browser = deviceBrowser.contexts()[0]
  } else {
    browser = await chromium.launchPersistentContext(profile, {
      channel: 'chrome',
      headless: false,
      ignoreDefaultArgs: ['--disable-background-networking'],
      permissions: ['notifications'],
    })
  }
  await browser.addCookies([{ name: 'session', value: session, url: origin, httpOnly: true, sameSite: 'Lax' }])
  const page = await browser.newPage()
  if (android) {
    devicePage = page
    console.log('휴대폰 Chrome에 권한 요청이 보이면 알림을 허용해 주세요.')
  }
  await page.goto(origin + '/app/notifications')
  await page.getByRole('button', { name: '이 기기에서 알림 켜기', exact: true }).click({ timeout: 15000 })
  const button = page.getByRole('button', { name: '이 기기에 시험 알림 보내기' })
  try {
    await button.waitFor({ timeout: android ? 90000 : 45000 })
  } catch {
    throw new Error('Chrome push subscription: ' + (await page.getByRole('status').allTextContents()))
  }
  await button.click()
  await page.getByText(/시험 알림을 예약했습니다/).waitFor()
  const worker = await fetch(origin + '/api/jobs/push', {
    headers: { Authorization: 'Bearer ' + process.env.CRON_SECRET },
  })
  assert.equal(worker.status, 200)
  await page.waitForFunction(
    async () => {
      const sw = await navigator.serviceWorker.ready
      return (await sw.getNotifications()).some(
        (n) => n.title === '원우수첩' && n.body === '새 알림이 있습니다.',
      )
    },
    null,
    { timeout: 35000 },
  )
  const publisherSession = token()
  await transaction(async (db) => {
    const {
      rows: [actor],
    } = await db.query(
      `insert into members(kakao_subject,name,cohort,role,status,consent)
      values ($1,'게시 검수','검수','super_admin','active','{}') returning id`,
      ['test-' + token()],
    )
    publisher = actor.id
    await db.query(
      "insert into sessions(digest,member_id,expires_at) values ($1,$2,now()+interval '1 hour')",
      [digest(publisherSession), publisher],
    )
  })
  for (const [route, item] of [
    [
      'saveNotice',
      {
        title: '검수 공지',
        body: '공지 본문',
        category: '일반',
        target: '현재 기수',
        publishedAt: new Date().toISOString(),
        status: 'published',
      },
    ],
    [
      'submitEvent',
      {
        title: '검수 행사',
        date: '2030-01-02',
        time: '12:00',
        place: '강의실',
        category: '문화',
        target: '현재 기수',
      },
    ],
  ]) {
    const post = await fetch(origin + '/api/' + route, {
      method: 'POST',
      headers: {
        Origin: origin,
        Cookie: 'session=' + publisherSession,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ item }),
    })
    assert.equal(post.status, 200)
    const { id } = await post.json()
    const href = '/app/' + (route === 'saveNotice' ? 'notices/' : 'events/') + id
    const {
      rows: [notification],
    } = await transaction((db) => db.query('select id from inbox where owner=$1 and href=$2', [member, href]))
    assert.ok(notification)
    const dispatch = await fetch(origin + '/api/jobs/push', {
      headers: { Authorization: 'Bearer ' + process.env.CRON_SECRET },
    })
    assert.equal(dispatch.status, 200)
    await page.waitForFunction(
      async (tag) => {
        const reg = await navigator.serviceWorker.ready
        return (await reg.getNotifications({ tag })).some(
          (n) => n.body === '새 알림이 있습니다.' && n.data.url.endsWith('/app/notifications'),
        )
      },
      notification.id,
      { timeout: 35000 },
    )
    await page.goto(origin + '/app/notifications')
    await page.getByRole('button', { name: new RegExp(item.title) }).click()
    await page.getByRole('heading', { name: item.title, exact: true }).waitFor()
    await page.waitForFunction(async (id) => {
      const data = await (await fetch('/api/state?view=/app/notifications')).json()
      return data.notifications.some((n) => n.id === id && n.read)
    }, notification.id)
  }
  console.log('PASS published notice + event → Chrome notifications → inbox links → read state')
  console.log(android ? 'Android 기기' : '데스크톱 Chrome')
  console.log('PASS Chrome push service → registered service worker → displayed notification')
} finally {
  if (android) {
    if (devicePage) {
      await devicePage
        .evaluate(async () => {
          const reg = await navigator.serviceWorker.getRegistration('/')
          await (await reg?.pushManager.getSubscription())?.unsubscribe()
          await fetch('/api/logout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
          })
        })
        .catch(() => {})
      await devicePage.close().catch(() => {})
    }
    if (forwardPort) adb('forward', '--remove', 'tcp:' + forwardPort)
    if (reversePort) adb('reverse', '--remove', 'tcp:' + reversePort)
  } else await browser?.close()
  if (publisher)
    await transaction(async (db) => {
      await db.query('delete from audits where actor=$1', [publisher])
      await db.query('delete from posts where author=$1', [publisher])
      await db.query('delete from members where id=$1', [publisher])
    })
  if (member) await transaction((db) => db.query('delete from members where id=$1', [member]))
  await database().end()
  await rm(profile, { recursive: true, force: true })
}
