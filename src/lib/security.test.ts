/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { appPath } from './returnPath'

describe('private content boundaries', () => {
  it('routes notification clicks only to local application pages', () => {
    expect(appPath('/app/classes/123?tab=details')).toBe('/app/classes/123?tab=details')
    expect(appPath('https://other.example/app/classes/123')).toBe('/app')
    expect(appPath('/auth/login', '/app/notifications')).toBe('/app/notifications')
  })

  it('does not intercept private images, signed URLs, or authenticated asset requests', () => {
    const events = new Map<string, (event: unknown) => void>()
    const origin = 'https://members.example'
    runInNewContext(readFileSync(resolve('public/sw.js'), 'utf8'), {
      URL, self: { location: { origin }, addEventListener: (type: string, listener: (e: unknown) => void) => events.set(type, listener) },
    })
    for (const [path, authenticated] of [
      ['/storage/v1/object/sign/profile-images/photo.webp?token=sample', false],
      ['/rest/v1/directory_members', false], ['/assets/file.js?token=sample', false], ['/assets/file.js', true],
    ] as const) {
      const request = new Request(origin + path, { headers: authenticated ? { Authorization: 'Bearer sample' } : {} })
      const respondWith = vi.fn()
      events.get('fetch')!({ request, respondWith })
      expect(respondWith).not.toHaveBeenCalled()
    }
  })

  it('keeps even direct navigations to private media and OAuth callbacks outside the shell cache', () => {
    const events = new Map<string, (event: unknown) => void>()
    const origin = 'https://members.example'
    runInNewContext(readFileSync(resolve('public/sw.js'), 'utf8'), {
      URL, self: { location: { origin }, addEventListener: (type: string, listener: (e: unknown) => void) => events.set(type, listener) },
    })
    for (const pathname of ['/api/photo/private', '/api/attachment/private', '/api/auth/callback?code=test']) {
      const respondWith = vi.fn()
      events.get('fetch')!({ request: {method:'GET',mode:'navigate',url:origin+pathname}, respondWith })
      expect(respondWith).not.toHaveBeenCalled()
    }
  })
})
