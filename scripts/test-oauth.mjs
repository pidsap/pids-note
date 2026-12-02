// Exercise the real HTTP routes and database with an in-process Kakao response fixture.
import assert from 'node:assert/strict'
import http from 'node:http'
import { once } from 'node:events'
import { database, token, transaction } from '../server/db.mjs'
import handler from '../api/community.mjs'
assert.match(
  new URL(process.env.DATABASE_URL).searchParams.get('host') || '',
  /^\/tmp\/mba-neon-pg\.[A-Za-z0-9]+$/,
)
const server = http.createServer(handler).listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
Object.assign(process.env, {
  APP_ORIGIN: origin,
  KAKAO_APP_ID: '901',
  KAKAO_CLIENT_ID: 'test',
  KAKAO_CLIENT_SECRET: 'fixture',
})
const httpFetch = globalThis.fetch
const memberNumber =
  Number.parseInt(
    token()
      .split('')
      .reduce((n, c) => n + c.charCodeAt(0), 0),
  ) + Date.now()
globalThis.fetch = async (url, opts) => {
  if (String(url) === 'https://kauth.kakao.com/oauth/token') {
    assert.equal(opts.body.get('redirect_uri'), origin + '/api/auth/callback')
    return Response.json({ access_token: 'test-access' })
  }
  assert.equal(String(url), 'https://kapi.kakao.com/v1/user/access_token_info')
  assert.equal(opts.headers.Authorization, 'Bearer test-access')
  return Response.json({ app_id: 901, id: memberNumber })
}
try {
  const start = await httpFetch(origin + '/api/auth/kakao?next=/app/notices/abc', { redirect: 'manual' })
  assert.equal(start.status, 302)
  const state = new URL(start.headers.get('location')).searchParams.get('state')
  const cookie = start.headers.getSetCookie()[0].split(';')[0]
  const callback = origin + '/api/auth/callback?code=fixture&state=' + state
  assert.equal((await httpFetch(callback, { redirect: 'manual' })).status, 400)
  const verified = await httpFetch(callback, { redirect: 'manual', headers: { cookie } })
  assert.equal(verified.status, 303)
  assert.equal(verified.headers.get('location'), '/app/notices/abc')
  const session = verified.headers.getSetCookie().find((v) => v.startsWith('session='))
  assert.match(session, /HttpOnly/)
  const response = await httpFetch(origin + '/api/account', { headers: { cookie: session.split(';')[0] } })
  assert.equal((await response.json()).stage, 'new')
  assert.equal((await httpFetch(callback, { redirect: 'manual', headers: { cookie } })).status, 400)
  const staffStart = await httpFetch(origin + '/api/auth/kakao?next=/staff',{redirect:'manual'})
  const staffState = new URL(staffStart.headers.get('location')).searchParams.get('state')
  const staffCallback=origin+'/api/auth/callback?code=fixture&state='+staffState
  const retry=await httpFetch(staffCallback,{redirect:'manual',headers:{accept:'text/html'}})
  assert.equal(retry.headers.get('location'),'/staff?login=retry')
  const staffLogin=await httpFetch(staffCallback,{redirect:'manual',headers:{cookie:staffStart.headers.getSetCookie()[0].split(';')[0]}})
  assert.equal(staffLogin.headers.get('location'),'/staff')
  const sessionCookie = response => response.headers.getSetCookie().find(v=>v.startsWith('session=')).split(';')[0]
  const post = async (path, cookie, body) => {
    const result = await httpFetch(origin+'/api/'+path,{method:'POST',headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(body)})
    assert.equal(result.status,200,path)
  }
  async function signInAgain(next) {
    const start = await httpFetch(origin+'/api/auth/kakao?next='+next,{redirect:'manual'})
    const state = new URL(start.headers.get('location')).searchParams.get('state')
    return httpFetch(origin+'/api/auth/callback?code=fixture&state='+state,{redirect:'manual',headers:{cookie:start.headers.getSetCookie()[0].split(';')[0]}})
  }
  const link = (await transaction(db=>db.query('select secret from staff_signup_link'))).rows[0].secret
  const first = sessionCookie(staffLogin)
  const consent = {required:true,contactSharing:false,marketing:false}
  await post('register-staff',first+'; staffInvite='+link,{company:'연구소',position:'교수',familyName:'검',givenName:'수',agreed:true})
  await post('onboard',first,consent)
  const old=(await (await httpFetch(origin+'/api/account',{headers:{cookie:first}})).json()).session
  await post('withdrawSelf',first,{confirmed:true})
  const attempts=await Promise.all([signInAgain('/staff'),signInAgain('/staff')])
  for(const result of attempts) assert.equal(result.headers.get('location'),'/staff')
  const fresh=sessionCookie(attempts[0])
  assert.equal((await (await httpFetch(origin+'/api/account',{headers:{cookie:fresh}})).json()).stage,'new')
  await post('register-staff',fresh+'; staffInvite='+link,{company:'연구소',position:'교수',familyName:'검',givenName:'수',agreed:true})
  await post('onboard',fresh,consent)
  const current=(await (await httpFetch(origin+'/api/view?path=/app/members',{headers:{cookie:fresh}})).json()).state.members[0]
  assert.notEqual(current.id,old.userId)
  assert.equal(current.role,'super_admin')
  assert.equal(current.isStaff,true)
  assert.equal(current.cohort,'')
  assert.equal((await (await httpFetch(origin+'/api/account',{headers:{cookie:sessionCookie(attempts[1])}})).json()).session.userId,current.id)
  await post('withdrawSelf',fresh,{confirmed:true})
  const ordinary=sessionCookie(await signInAgain('/app'))
  await post('register',ordinary,{company:'연구소',position:'연구원',familyName:'검',givenName:'수',agreed:true,cohort:'AMP 999기'})
  await post('onboard',ordinary,consent)
  const member=(await (await httpFetch(origin+'/api/account',{headers:{cookie:ordinary}})).json()).session
  await transaction(db=>db.query("update members set status='withdrawn' where id=$1",[member.userId]))
  assert.equal((await signInAgain('/staff')).status,403)
  console.log('PASS voluntary rejoin twice with fresh consent, staff and ordinary signup, concurrent callbacks and administrative removal guard')
  console.log(
    'PASS Kakao callback contract, state-cookie binding, single use, session creation and return path (provider responses simulated)',
  )
} finally {
  globalThis.fetch = httpFetch
  await database().end()
  server.close()
}
