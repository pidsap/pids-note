import { generateKeyPairSync } from 'node:crypto'

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
const publicJwk = publicKey.export({ format: 'jwk' })
const privateJwk = privateKey.export({ format: 'jwk' })
if (!publicJwk.x || !publicJwk.y || !privateJwk.d) throw new Error('VAPID 키를 생성하지 못했습니다.')

const publicBytes = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(publicJwk.x, 'base64url'),
  Buffer.from(publicJwk.y, 'base64url'),
])

process.stdout.write([
  `VITE_VAPID_PUBLIC_KEY=${publicBytes.toString('base64url')}`,
  `VAPID_PUBLIC_KEY=${publicBytes.toString('base64url')}`,
  `VAPID_PRIVATE_KEY=${privateJwk.d}`,
  'VAPID_SUBJECT=mailto:your-admin@example.com',
].join('\n') + '\n')
