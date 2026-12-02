import pg from 'pg'
import { createHash, randomBytes } from 'node:crypto'

let pool
export function database() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')
  if (pool) return pool
  const connection = new URL(process.env.DATABASE_URL)
  if (process.env.VERCEL) {
    requireValue(connection.hostname.endsWith('.neon.tech'), 503)
    connection.searchParams.set('sslmode', 'verify-full')
  }
  return (pool ??= new pg.Pool({
    connectionString: connection.toString(),
    max: 3,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 10000,
  }))
}
export async function transaction(work) {
  const client = await database().connect()
  try {
    await client.query("begin; set local search_path = community, pg_catalog; set local statement_timeout = '8s'")
    const result = await work(client)
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback')
    throw error
  } finally {
    client.release()
  }
}
export const token = () => randomBytes(32).toString('base64url')
export const digest = (value) => createHash('sha256').update(value).digest('hex')
export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
export function requireValue(ok, status = 400, message = '요청 내용을 확인해 주세요.') {
  if (!ok) throw new ApiError(status, message)
}
export function appOrigin() {
  const url = new URL(process.env.APP_ORIGIN)
  requireValue(
    url.protocol === 'https:' || (!process.env.VERCEL && ['localhost', '127.0.0.1'].includes(url.hostname)),
    503,
  )
  return url.origin
}
export function cookieName(name) {
  return (appOrigin().startsWith('https:') ? '__Host-' : '') + name
}
export function cookie(name, value, age) {
  return (
    cookieName(name) +
    '=' +
    value +
    '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
    age +
    (appOrigin().startsWith('https:') ? '; Secure' : '')
  )
}
export function readCookie(req, name) {
  const prefix = cookieName(name) + '='
  return (
    (req.headers.cookie || '')
      .split(';')
      .map((item) => item.trim())
      .find((item) => item.startsWith(prefix))
      ?.slice(prefix.length) || ''
  )
}
export async function identity(client, req) {
  const { rows } = await client.query(
    `select m.*,s.digest,s.verified_at
    from sessions s join members m on m.id=s.member_id where s.digest=$1 and s.expires_at>now()`,
    [digest(readCookie(req, 'session'))],
  )
  const member = rows[0]
  // Applicants who registered before instant signup keep their original consent flow.
  if (member?.status === 'pending' && member.role === 'member') {
    const activated = await client.query(
      "update members set status='active' where id=$1 and status='pending' and role='member' returning status", [member.id],
    )
    if (!activated.rowCount) return identity(client, req)
    member.status = activated.rows[0].status
    await client.query("insert into audits(actor,action,target) values ($1::uuid,'기존 가입 신청 활성화',($1::uuid)::text)", [member.id])
  }
  return member
}
export const active = (user) => user && ['active', 'alumni'].includes(user.status)
export function authorized(user) {
  requireValue(user, 401)
  requireValue(
    active(user) && user.consent,
    403,
  )
}
export function admin(user) {
  authorized(user)
  requireValue(user.role === 'super_admin', 403)
}
export function recent(user) {
  requireValue(
    Date.now() - new Date(user.verified_at).getTime() < 900000,
    403,
    '다시 로그인한 뒤 시도해 주세요.',
  )
}

export async function rateLimit(db, bucket, max, seconds = 60) {
  const period = Math.floor(Date.now() / (seconds * 1000)) * seconds
  const result = await db.query(
    `insert into rate_limits(bucket,period,hits) values($1,$2,1)
    on conflict(bucket,period) do update set hits=rate_limits.hits+1 where rate_limits.hits<$3 returning hits`,
    [bucket, period, max],
  )
  requireValue(result.rowCount, 429, '요청이 많습니다. 잠시 후 다시 시도해 주세요.')
}

export async function chargeDownload(db, userId, bytes) {
  // Reserve before Blob I/O. Failed upstream reads count toward the conservative limit.
  for (const [scope, limit] of [
    ['site', 2000000000],
    [userId, 30000000],
  ]) {
    const result = await db.query(
      `insert into download_usage(scope,bytes) values($1,$2)
      on conflict(day,scope) do update set bytes=download_usage.bytes+excluded.bytes
      where download_usage.bytes+excluded.bytes <= $3 returning bytes`,
      [scope, bytes, limit],
    )
    requireValue(result.rowCount, 429, '오늘의 파일 열람 용량을 모두 사용했습니다. 내일 다시 시도해 주세요.')
  }
}
