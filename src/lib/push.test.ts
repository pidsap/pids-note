import { afterEach, expect, it, vi } from 'vitest'
import { pushPrerequisite, subscribeToPush } from './push'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

it('홈 화면으로 설치하기 전에는 iPad 데스크톱 모드에서도 설치 순서를 안내한다', () => {
  vi.stubGlobal('isSecureContext', true)
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel')
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true })
  try { expect(pushPrerequisite()).toContain('홈 화면에 추가') }
  finally { Reflect.deleteProperty(navigator, 'maxTouchPoints') }
})

it('알림 켜기를 누르면 먼저 권한을 요청한 다음 VAPID 키로 구독한다', async () => {
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('PushManager', class {})
  vi.stubEnv('VITE_VAPID_PUBLIC_KEY', 'BAE')
  const permission = vi.fn().mockResolvedValue('granted')
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: permission })
  const json = { endpoint: 'https://example.test/device', keys: { auth: 'abc', p256dh: 'xyz' } }
  const subscribe = vi.fn().mockResolvedValue({ toJSON: () => json })
  const pushManager = { getSubscription: async () => null, subscribe }
  const register = vi.fn()
  Object.defineProperty(navigator, 'serviceWorker', { value: { register, ready: Promise.resolve({ pushManager }) }, configurable: true })
  try {
    const setup = subscribeToPush('member')
    expect(permission).toHaveBeenCalledOnce()
    expect(register).not.toHaveBeenCalled()
    expect(await setup).toMatchObject({ ok: true, subscription: json, endpointHash: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect(subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: Uint8Array.from([4, 1]) })
  } finally { Reflect.deleteProperty(navigator, 'serviceWorker') }
})
