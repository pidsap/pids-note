import {api} from './api'

export interface PushSetupResult {
  ok: boolean
  message: string
  endpointHash?: string
  subscription?: PushSubscriptionJSON
}

function decodeVapidKey(value: string) {
  const padding = '='.repeat((4 - value.length % 4) % 4)
  const binary = atob((value + padding).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

export async function endpointHash(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches
    || Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
}

export function pushPrerequisite() {
  if (!window.isSecureContext) return 'HTTPS 주소에서 열어 주세요.'
  if (isIos() && !isStandalone()) return '아이폰이나 아이패드는 먼저 원우수첩을 홈 화면에 추가하세요. 홈 화면의 원우수첩 아이콘을 열면 알림을 켤 수 있어요.'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return '웹 푸시를 지원하는 최신 브라우저로 열어 주세요.'
  }
  if (Notification.permission === 'denied') return '알림이 차단되어 있습니다. 기기 또는 브라우저 설정에서 원우수첩 알림을 허용해 주세요.'
  return ''
}

export function usesCurrentPushKey(subscription: PushSubscription) {
  const configured = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim()
  if (!configured) return false
  const key = decodeVapidKey(configured)
  const oldKey = subscription.options.applicationServerKey
  return !oldKey || (oldKey.byteLength === key.length && new Uint8Array(oldKey).every((byte, i) => byte === key[i]))
}

export async function currentPushSubscription() {
  if (!navigator.serviceWorker) return null
  const registration = await navigator.serviceWorker.getRegistration('/')
  return await registration?.pushManager?.getSubscription() ?? null
}

async function withinSetupTimeout<T>(operation: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new DOMException('푸시 서비스 연결 시간 초과', 'TimeoutError')), 30000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export async function subscribeToPush(userId: string): Promise<PushSetupResult> {
  const issue = pushPrerequisite()
  if (issue) return { ok: false, message: issue }
  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim()
  if (!vapidPublicKey) return { ok: false, message: '지금은 알림을 켤 수 없습니다. 잠시 후 다시 시도해 주세요.' }

  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
  if (permission !== 'granted') return { ok: false, message: permission === 'denied'
    ? '알림을 차단했습니다. 다시 받으려면 이 기기의 알림 설정을 바꿔 주세요.'
    : '알림을 켜지 않았습니다. 원하실 때 다시 켤 수 있어요.' }

  // Register here too so a failed initial registration can be retried on tap.
  await withinSetupTimeout(navigator.serviceWorker.register('/sw.js', { scope: '/' }))
  const registration = await withinSetupTimeout(navigator.serviceWorker.ready)
  let subscription = await registration.pushManager.getSubscription()
  const key = decodeVapidKey(vapidPublicKey)
  if (subscription) {
    if (!usesCurrentPushKey(subscription) || !await registeredForUser(userId, subscription)) {
      if (!await subscription.unsubscribe()) throw new Error('기존 구독을 갱신하지 못했습니다.')
      subscription = null
    }
  }
  if (!subscription) {
    subscription = await withinSetupTimeout(registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    }))
  }
  const json = subscription.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) throw new Error('브라우저 푸시 구독 정보를 만들지 못했습니다.')
  return {
    ok: true,
    message: '이 기기에서 푸시 알림을 받을 수 있습니다.',
    endpointHash: await endpointHash(json.endpoint),
    subscription: json,
  }
}

export async function registeredForUser(userId: string, subscription: PushSubscription) {
  return Boolean(userId && (await api<{enabled:boolean}>('pushCheck',{endpoint:subscription.endpoint})).enabled)
}
