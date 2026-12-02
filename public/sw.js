const CACHE = 'ku-executive-shell-v5'
const SHELL = ['/', '/manifest.webmanifest']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('ku-executive-shell-') && key !== CACHE).map((key) => caches.delete(key)))),
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return
  const url = new URL(event.request.url)
  if (url.pathname.startsWith('/api/')) return
  const navigation = event.request.mode === 'navigate'
  const asset = /^\/(?:assets|icons|brand|demo)\/[a-zA-Z0-9_.-]+$/.test(url.pathname)
    || url.pathname === '/manifest.webmanifest'
  if (!navigation && (!asset || event.request.headers.has('Authorization') || url.search && !/^\?v=\d+$/.test(url.search))) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    try {
      const response = await fetch(event.request)
      if (!navigation && response.ok && !response.redirected && !/no-store|private/i.test(response.headers.get('Cache-Control') || '')) {
        await cache.put(event.request, response.clone()).catch(() => {})
      }
      return response
    } catch {
      return await cache.match(navigation ? '/' : event.request) || Response.error()
    }
  })())
})

function notificationUrl(raw) {
  try {
    const url = new URL(raw, self.location.origin)
    if (url.origin === self.location.origin && /^\/(app|admin)(\/|$)/.test(url.pathname)) return url.href
  } catch { /* Fall back to the inbox. */ }
  return new URL('/app/notifications', self.location.origin).href
}

self.addEventListener('push', (event) => {
  let payload = {}
  try { payload = event.data?.json() ?? {} } catch { payload = { body: event.data?.text() ?? '' } }
  const title = typeof payload.title === 'string' && payload.title.trim() ? payload.title.trim() : '원우수첩'
  const body = typeof payload.body === 'string' ? payload.body.slice(0, 180) : '새 알림이 도착했습니다.'
  const url = notificationUrl(payload.url)
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: typeof payload.tag === 'string' ? payload.tag : undefined,
    data: { url },
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = notificationUrl(event.notification.data?.url)
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (new URL(client.url).origin !== self.location.origin) continue
      try {
        const target = client.url === targetUrl ? client : await client.navigate(targetUrl)
        if (target) return await target.focus()
      } catch { /* The window may have closed since matchAll. */ }
    }
    return self.clients.openWindow(targetUrl)
  })())
})
