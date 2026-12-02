import { appOrigin, cookie, digest, readCookie, rateLimit, requireValue, token, transaction } from './db.mjs'

const redirect = () => appOrigin() + '/api/auth/callback'
export async function kakaoStart(req, res, url) {
  requireValue(
    process.env.KAKAO_CLIENT_ID && process.env.KAKAO_CLIENT_SECRET,
    503,
    '카카오 연결 설정을 확인해 주세요.',
  )
  const back = url.searchParams.get('next') || ''
  const staff = back === '/staff' || back === '/auth/staff'
  const state = (staff ? 'staff.' : '') + token()
  const path = staff ? '/staff' : /^\/app(?:\/[A-Za-z0-9_-]+)*$/.test(back) ? back : '/app'
  await transaction(async (db) => {
    const source = process.env.VERCEL ? req.headers['x-vercel-forwarded-for'] : req.socket.remoteAddress
    await rateLimit(db, 'oauth:' + digest(String(source)), 30)
    await db.query('delete from oauth_states where expires_at < now()')
    await db.query("insert into oauth_states values ($1,now()+interval '10 minutes',$2)", [digest(state), path])
  })
  const auth = new URL('https://kauth.kakao.com/oauth/authorize')
  auth.search = new URLSearchParams({
    response_type: 'code',
    client_id: process.env.KAKAO_CLIENT_ID,
    redirect_uri: redirect(),
    state,
  }).toString()
  if (url.searchParams.get('reauth') === '1') auth.searchParams.set('prompt', 'login')
  res.setHeader('Set-Cookie', cookie('kakao', state, 600))
  res.writeHead(302, { Location: auth.href }).end()
}

export async function kakaoCallback(req, res, url) {
  const state = url.searchParams.get('state')
  requireValue(state && state === readCookie(req, 'kakao'), 400)
  res.setHeader('Set-Cookie', cookie('kakao', '', 0))
  const { rows } = await transaction((db) =>
    db.query('delete from oauth_states where digest=$1 and expires_at>now() returning return_path', [
      digest(state),
    ]),
  )
  const code = url.searchParams.get('code')
  requireValue(rows.length, 400)
  if (!code) return res.writeHead(303, { Location: ['/auth/staff','/staff'].includes(rows[0].return_path) ? '/staff' : '/auth/login' }).end()
  const response = await fetch('https://kauth.kakao.com/oauth/token', {
    method: 'POST',
    signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirect(),
      client_id: process.env.KAKAO_CLIENT_ID,
      client_secret: process.env.KAKAO_CLIENT_SECRET,
    }),
  })
  requireValue(response.ok, 401, '카카오 로그인을 다시 시도해 주세요.')
  const { access_token } = await response.json()
  const verified = await fetch('https://kapi.kakao.com/v1/user/access_token_info', {
    signal: AbortSignal.timeout(8000),
    headers: { Authorization: 'Bearer ' + access_token },
  })
  requireValue(verified.ok, 401)
  const account = await verified.json()
  requireValue(
    Number.isSafeInteger(account.id) && account.id > 0 && String(account.app_id) === process.env.KAKAO_APP_ID,
    401,
  )
  const session = token()
  await transaction(async (db) => {
    const subject = String(account.id)
    // Concurrent callbacks for the same person must pick the same new membership.
    await db.query('select pg_advisory_xact_lock(hashtextextended($1,92345816))',[subject])
    await db.query('insert into members(kakao_subject) values ($1) on conflict(kakao_subject) do nothing', [subject])
    const { rows: [member] } = await db.query('select id,status from members where kakao_subject=$1 for update', [subject])
    requireValue(member.status !== 'suspended', 403)
    let memberId = member.id
    if (member.status === 'withdrawn') {
      const { rows: [rejoin] } = await db.query('select community.rejoin_after_withdrawal($1) as id', [member.id])
      requireValue(rejoin.id, 403)
      memberId = rejoin.id
    }
    await db.query('delete from sessions where digest=$1 or expires_at<=now()', [
      digest(readCookie(req, 'session')),
    ])
    await db.query("insert into sessions(digest,member_id,expires_at) values ($1,$2,now()+interval '7 days')", [
      digest(session),
      memberId,
    ])
  })
  res.setHeader('Set-Cookie', [cookie('kakao', '', 0), cookie('session', session, 604800)])
  res.writeHead(303, { Location: rows[0].return_path }).end()
}
