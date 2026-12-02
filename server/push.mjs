import { requireValue, transaction } from './db.mjs'
import { notify } from './community.mjs'

function validEndpoint(value) {
  if (typeof value !== 'string' || value.length > 2048) return false
  let url
  try {
    url = new URL(value)
  } catch {
    return false
  }
  const host = url.hostname
  return (
    url.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !url.port &&
    !url.hash &&
    (host === 'fcm.googleapis.com' ||
      host === 'web.push.apple.com' ||
      host.endsWith('.push.apple.com') ||
      host === 'updates.push.services.mozilla.com')
  )
}
export async function pushAction(db, u, action, b) {
  requireValue(validEndpoint(b.endpoint))
  if (action === 'pushTest') {
    const {
      rows: [sub],
    } = await db.query(
      'select id from subscriptions where endpoint=$1 and owner=$2 and session_digest=$3 for update',
      [b.endpoint, u.id, u.digest],
    )
    requireValue(sub, 404)
    const { rowCount } = await db.query(
      "select 1 from inbox where owner=$1 and kind='system' and title='시험 알림' and created_at>now()-interval '1 minute'",
      [u.id],
    )
    requireValue(!rowCount, 429, '1분 뒤 다시 시도해 주세요.')
    await db.query(
      `with i as (insert into inbox(owner,kind,title,body,href) values($1,'system','시험 알림','기기 수신 확인','/app/notifications') returning id)
      insert into deliveries select id,$2,0,now() from i`,
      [u.id, sub.id],
    )
    return {}
  }
  if (action === 'pushCheck')
    return {
      enabled: !!(
        await db.query('select 1 from subscriptions where endpoint=$1 and owner=$2 and session_digest=$3', [
          b.endpoint,
          u.id,
          u.digest,
        ])
      ).rowCount,
    }
  if (action === 'unsubscribe') {
    await db.query('delete from subscriptions where endpoint=$1 and owner=$2', [b.endpoint, u.id])
    return {}
  }
  requireValue(
    action === 'subscribe' &&
      /^[A-Za-z0-9_-]{87}$/.test(b.keys?.p256dh) &&
      /^[A-Za-z0-9_-]{22}$/.test(b.keys?.auth),
  )
  await db.query('select id from members where id=$1 for update', [u.id])
  const {
    rows: [usage],
  } = await db.query('select count(*)::int as n from subscriptions where owner=$1 and endpoint<>$2', [
    u.id,
    b.endpoint,
  ])
  requireValue(usage.n < 5, 409)
  const registration = await db.query(
    `insert into subscriptions(owner,session_digest,endpoint,keys) values($1,$2,$3,$4) on conflict(endpoint) do update set session_digest=excluded.session_digest,keys=excluded.keys where subscriptions.owner=excluded.owner`,
    [u.id, u.digest, b.endpoint, { p256dh: b.keys.p256dh, auth: b.keys.auth }],
  )
  requireValue(registration.rowCount, 409, '기존 기기 구독을 해제한 뒤 다시 시도해 주세요.')
  return {}
}
export async function dispatch(sendNotification) {
  const webpush = await import('web-push')
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT,
    process.env.VITE_VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  )
  await transaction(async (db) => {
    const { rows } = await db.query(`update posts set status='published' where id in
      (select id from posts where kind='notice' and status='scheduled' and (payload->>'publishedAt')::timestamptz <= now() limit 16 for update skip locked) returning *`)
    for (const p of rows)
      await notify(
        db,
        'notice',
        p.payload.title,
        '새 공지가 있습니다.',
        '/app/notices/' + p.id,
        p.cohort,
        p.payload.target === '관리자',
      )
    await db.query(`with ended as (
      update posts set status='archived' where kind='event' and status='published'
        and ((payload->>'date') || ' ' || (payload->>'time')) < to_char(now() at time zone 'Asia/Seoul','YYYY-MM-DD HH24:MI')
      returning id) insert into audits(action,target) select '행사 자동 보관',id::text from ended`)
    await db.query('delete from download_usage where day<current_date-2')
    await db.query('delete from rate_limits where period < extract(epoch from now())-86400')
    await db.query("delete from inbox where created_at<now()-interval '90 days'")
    await db.query('delete from sessions where expires_at<=now()')
  })
  const deadline = Date.now() + 35000
  let processed = 0
  while (processed < 1200 && Date.now() < deadline) {
    const count = await sendBatch(sendNotification ?? webpush.sendNotification)
    processed += count
    if (count < 40) break
  }
  return { processed }
}
async function sendBatch(sendNotification) {
  const { rows } = await transaction((db) =>
    db.query(`with due as (
    select d.notification,d.subscription from deliveries d join subscriptions s on s.id=d.subscription join members m on m.id=s.owner
    join inbox i on i.id=d.notification
    where next_attempt<=now() and attempts<5 and m.status in ('active','alumni')
      and coalesce((m.preferences->>(i.kind || 'Push'))::boolean,true)
      and i.created_at>coalesce((m.preferences->>(i.kind || 'PushDisabledAt'))::timestamptz,'-infinity')
    order by next_attempt limit 40 for update of d skip locked),
    claimed as (update deliveries d set attempts=attempts+1,next_attempt=now()+interval '4 minutes' from due where d.notification=due.notification and d.subscription=due.subscription returning d.*)
    select c.*,s.endpoint,s.keys from claimed c join subscriptions s on s.id=c.subscription`),
  )
  const outcomes = { retry: 0, expired: 0, exhausted: 0 }
  const finished = []
  const expiredSubscriptions = []
  await Promise.all(
    rows.map(async (job) => {
      let remove = false,
        expired = false
      try {
        requireValue(validEndpoint(job.endpoint))
        await sendNotification(
          { endpoint: job.endpoint, keys: job.keys },
          JSON.stringify({
            title: '원우수첩',
            body: '새 알림이 있습니다.',
            url: '/app/notifications',
            tag: job.notification,
          }),
          { TTL: 600, timeout: 5000 },
        )
        remove = true
      } catch (e) {
        expired = [404, 410].includes(e.statusCode)
        remove = job.attempts >= 5
        if (expired) outcomes.expired++
        else if (remove) outcomes.exhausted++
        else outcomes.retry++
      }
      if (expired) expiredSubscriptions.push(job)
      else if (remove) finished.push(job)
    }),
  )
  // A single commit acknowledges the whole batch after all provider calls finish.
  if (expiredSubscriptions.length || finished.length) {
    await transaction(async (db) => {
      if (expiredSubscriptions.length) {
        await db.query(
          'delete from subscriptions s using unnest($1::uuid[], $2::text[]) expired(id,endpoint) where s.id=expired.id and s.endpoint=expired.endpoint',
          [expiredSubscriptions.map(j => j.subscription), expiredSubscriptions.map(j => j.endpoint)],
        )
      }
      if (finished.length) {
        await db.query(
          'delete from deliveries d using unnest($1::uuid[], $2::uuid[]) done(notification,subscription) where d.notification=done.notification and d.subscription=done.subscription',
          [finished.map(j => j.notification), finished.map(j => j.subscription)],
        )
      }
    })
  }
  if (outcomes.retry || outcomes.expired || outcomes.exhausted)
    console.info('Web Push delivery outcomes', outcomes)
  return rows.length
}
