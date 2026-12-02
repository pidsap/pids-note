import assert from 'node:assert/strict'
import { setTimeout } from 'node:timers/promises'

const { VERCEL_ORG_ID, VERCEL_PROJECT_ID, VERCEL_TOKEN, PRODUCTION_ORIGIN } = process.env
const id = process.argv[2]
assert.match(id, /^dpl_[A-Za-z0-9]+$/)
assert.match(VERCEL_PROJECT_ID, /^prj_[A-Za-z0-9]+$/)
assert.match(VERCEL_ORG_ID, /^team_[A-Za-z0-9]+$/)
assert.ok(VERCEL_TOKEN)
const origin = new URL(PRODUCTION_ORIGIN)
assert.equal(origin.protocol, 'https:')

async function vercel(method, path) {
  const url = new URL(path, 'https://api.vercel.com')
  url.searchParams.set('teamId', VERCEL_ORG_ID)
  const response = await fetch(url, {
    method, headers: { Authorization: 'Bearer ' + VERCEL_TOKEN },
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new Error('Vercel ' + method + ' ' + path + ' returned ' + response.status)
  return response
}

const candidate = await (await vercel('GET', '/v13/deployments/' + id)).json()
assert.equal(candidate.projectId, VERCEL_PROJECT_ID)
assert.equal(candidate.target, 'production')
assert.equal(candidate.readyState, 'READY')
await vercel('POST', '/v10/projects/' + VERCEL_PROJECT_ID + '/promote/' + id)

for (let attempt = 0; attempt < 30; attempt++) {
  const active = await (await vercel('GET', '/v13/deployments/' + encodeURIComponent(origin.hostname))).json()
  if (active.id === id) {
    console.log('Production domain points to the tested deployment:', id)
    break
  }
  if (attempt === 29) throw new Error('Production alias did not switch to the tested deployment')
  await setTimeout(2000)
}
