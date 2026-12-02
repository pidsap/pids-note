import assert from 'node:assert/strict'

const origin = new URL(process.argv[2])
const local = origin.protocol === 'http:' && origin.hostname === '127.0.0.1'
assert(local || (origin.protocol === 'https:' && origin.hostname.endsWith('.vercel.app')), 'Invalid candidate URL')
assert(origin.href === origin.origin + '/', 'Expected a deployment origin')
const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET
assert(!local || !bypass, 'Protection bypass requires HTTPS')
const request = path => fetch(new URL(path, origin), {
  redirect: 'error',
  headers: bypass ? { 'x-vercel-protection-bypass': bypass } : {},
  signal: AbortSignal.timeout(15000),
})
const login = await request('/auth/login')
assert.equal(login.status, 200)
const html = await login.text()
const entry = html.match(/<script[^>]+src="(\/assets\/[\w.-]+\.js)"/)?.[1]
assert(entry, 'Missing built login entry')
const js = await request(entry)
assert.equal(js.status, 200)
assert.match(js.headers.get('content-type') || '', /javascript/)
await js.body.cancel()
const view = await request('/api/view?path=/app')
assert.equal(view.status, 200)
assert.match(view.headers.get('cache-control') || '', /no-store/)
assert.deepEqual(await view.json(), { account: { session: null, stage: 'login' }, state: null })
const directory = await request('/api/members')
assert.equal(directory.status, 401)
assert.equal(typeof (await directory.json()).error, 'string')
const upload = await request('/api/upload')
assert.equal(upload.status, 405, 'Upload must reach the dedicated POST handler')
await upload.body.cancel()
console.log('Login bundle, anonymous session and protected directory verified')
