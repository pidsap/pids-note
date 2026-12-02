import assert from 'node:assert/strict'
import { database, digest, token, transaction } from '../server/db.mjs'
import { notify } from '../server/community.mjs'
import { dispatch } from '../server/push.mjs'

const local = new URL(process.env.DATABASE_URL)
const origin = new URL(process.env.APP_ORIGIN)
assert.match(local.searchParams.get('host') ?? '', /^\/tmp\/mba-neon-pg\.[a-zA-Z0-9]+$/)
assert.equal(origin.hostname, '127.0.0.1')
const cohort = 'retry-' + token()
const session = token()
let member
const query = (sql, params) => transaction((db) => db.query(sql, params))
async function notice() {
  await transaction((db) => notify(db, 'notice', '발송 검수', '시험 알림', '/app/notifications', cohort))
}
async function settings(on) {
  const response = await fetch(new URL('/api/settings', origin), {
    method: 'POST',
    headers: {
      Cookie: 'session=' + session,
      Origin: origin.origin,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ noticePush: on }),
  })
  assert.equal(response.status, 200)
}
async function subscribe() {
  return (
    await query(
      `insert into subscriptions(owner,session_digest,endpoint,keys)
    values ($1,$2,$3,'{}') returning id`,
      [member, digest(session), 'https://fcm.googleapis.com/qa/' + token()],
    )
  ).rows[0].id
}
async function queue(sub) {
  return (
    await query('select attempts,next_attempt>now() as deferred from deliveries where subscription=$1', [sub])
  ).rows
}
const advance = (sub) => query('update deliveries set next_attempt=now() where subscription=$1', [sub])
const providerError = (code) => Object.assign(new Error('synthetic provider response'), { statusCode: code })
try {
  member = (
    await query(
      `insert into members(kakao_subject,cohort,status,consent)
    values ($1,$2,'active','{}') returning id`,
      [cohort, cohort],
    )
  ).rows[0].id
  await query("insert into sessions(digest,member_id,expires_at) values($1,$2,now()+interval '1 hour')", [
    digest(session),
    member,
  ])
  await notice()
  assert.equal((await query('select id from inbox where owner=$1', [member])).rowCount, 1)
  const sub = await subscribe()
  await notice()
  let attempts = 0
  const recover = async () => {
    if (++attempts === 1) throw providerError(503)
  }
  assert.equal((await dispatch(recover)).processed, 1)
  assert.deepEqual(await queue(sub), [{ attempts: 1, deferred: true }])
  assert.equal((await dispatch(recover)).processed, 0)
  await advance(sub)
  assert.equal((await dispatch(recover)).processed, 1)
  assert.equal(attempts, 2)
  assert.deepEqual(await queue(sub), [])

  await notice()
  let failures = 0
  const unavailable = async () => {
    failures++
    throw providerError(503)
  }
  for (let i = 0; i < 6; i++) {
    await advance(sub)
    await dispatch(unavailable)
  }
  assert.equal(failures, 5)
  assert.deepEqual(await queue(sub), [])

  await notice()
  await settings(false)
  await notice()
  await settings(true)
  let unexpected = 0
  await dispatch(async () => {
    unexpected++
  })
  assert.equal(unexpected, 0, 'Turning notifications on should not deliver the backlog from before opting out')

  for (const status of [404, 410]) {
    const active = status === 404 ? sub : await subscribe()
    await notice()
    assert.equal(
      (
        await dispatch(async () => {
          throw providerError(status)
        })
      ).processed,
      1,
    )
    assert.equal((await query('select 1 from subscriptions where id=$1', [active])).rowCount, 0)
    assert.deepEqual(await queue(active), [])
  }
  const mixed = await Promise.all([subscribe(), subscribe(), subscribe()])
  const endpoints = (await query('select id,endpoint from subscriptions where id=any($1::uuid[])', [mixed])).rows
  const endpoint = (id) => endpoints.find(row => row.id === id).endpoint
  await notice()
  assert.equal((await dispatch(async (target) => {
    if (target.endpoint === endpoint(mixed[1])) throw providerError(503)
    if (target.endpoint === endpoint(mixed[2])) throw providerError(410)
  })).processed, 3)
  assert.deepEqual(await queue(mixed[0]), [])
  assert.deepEqual(await queue(mixed[1]), [{ attempts: 1, deferred: true }])
  assert.equal((await query('select 1 from subscriptions where id=$1', [mixed[2]])).rowCount, 0)
  console.log(
    'PASS push without subscribers, transient failure/recovery, five attempts maximum, opt-out and 404/410 cleanup (simulated provider)',
  )
} finally {
  if (member) await query('delete from members where id=$1', [member])
  await database().end()
}
