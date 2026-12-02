import { createECDH } from 'node:crypto'
import { appOrigin } from '../server/db.mjs'
const env = process.env
if (env.VERCEL && env.MIGRATION_DATABASE_URL) throw new Error('소유자 DB 연결은 관리 단말에서만 사용하세요.')
for (const name of [
  'APP_ORIGIN',
  'DATABASE_URL',
  'KAKAO_CLIENT_ID',
  'KAKAO_CLIENT_SECRET',
  'KAKAO_APP_ID',
  'BLOB_READ_WRITE_TOKEN',
  'VITE_VAPID_PUBLIC_KEY',
  'VAPID_PRIVATE_KEY',
  'VAPID_SUBJECT',
  'CRON_SECRET',
]) {
  if (!env[name]?.trim()) throw new Error('Vercel 환경변수 누락: ' + name)
}
if (!appOrigin().startsWith('https://') || env.APP_ORIGIN !== appOrigin())
  throw new Error('APP_ORIGIN에는 정확한 HTTPS 원본 주소가 필요합니다.')
const db = new URL(env.DATABASE_URL)
if (!db.hostname.endsWith('.neon.tech') || !['require', 'verify-full'].includes(db.searchParams.get('sslmode')))
  throw new Error('TLS가 활성화된 Neon 연결 문자열이 필요합니다.')
if (env.CRON_SECRET.length < 32)
  throw new Error('운영 보안 키 길이를 확인해 주세요.')
const curve = createECDH('prime256v1')
curve.setPrivateKey(Buffer.from(env.VAPID_PRIVATE_KEY, 'base64url'))
if (curve.getPublicKey().toString('base64url') !== env.VITE_VAPID_PUBLIC_KEY)
  throw new Error('VAPID 키 쌍이 일치하지 않습니다.')

// Check Node's actual server entry point, including native image dependencies.
await Promise.all([import('../api/community.mjs'), import('../api/photo-upload.mjs'), import('sharp')])

if (process.argv.includes('--release') && (process.env.VERCEL_ENV === 'production' || process.env.RELEASE_PREFLIGHT === 'live')) {
  const { verifyLive } = await import('./preflight-live.mjs')
  await verifyLive()
}
