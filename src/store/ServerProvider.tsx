import { maxAlbumSelection } from '../lib/albumUpload'
import { startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { AppStoreContext, type AppStoreValue, type Session } from './context'
import { useLocation, type Location } from 'react-router-dom'
import type { AppState } from '../types'
import { api } from '../lib/api'
import { currentPushSubscription, subscribeToPush } from '../lib/push'

const empty: AppState = {
  members: [],
  notices: [],
  classes: [],
  events: [],
  albums: [],
  audits: [],
  eventParticipationRequests: [],
  notifications: [],
  dataRequests: [],
  settings: {
    serviceName: '원우수첩',
    noticePush: true,
    classPush: true,
    eventPush: true,
  },
}
async function sendPhoto(file: File, album?: string) {
  const { optimizePhoto } = await import('../lib/images')
  const photo = await optimizePhoto(file, album ? 'album' : 'profile')
  return api('upload', { album, image: await encodeFile(photo) })
}

function encodeFile(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('파일을 읽지 못했습니다. 다시 선택해 주세요.'))
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.readAsDataURL(file)
  })
}

export function ServerProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const { pathname } = location
  const adminQuery = pathname === '/admin' ? location.search : ''
  const [view, setView] = useState<{
    account: { stage: string; session: Session | null }
    state: AppState
    location: Location | null
  }>({ account: { stage: 'login', session: null }, state: empty, location: null })
  const { account, state } = view
  const [error, setError] = useState('')
  const [viewFailed, setViewFailed] = useState(false)
  const inFlightView = useRef<AbortController | null>(null)
  const uploads = useRef(new WeakMap<File, { uploadId: string; sent: number; started: number }>())
  const revision = useRef(0)
  const latestLocation = useRef(location)
  const lastAccount = useRef(account)
  useLayoutEffect(() => {
    if (latestLocation.current.pathname !== pathname) revision.current++
    latestLocation.current = location
  }, [location, pathname])
  const refresh = useCallback(async () => {
    const locationToLoad = latestLocation.current
    let path = locationToLoad.pathname
    if (path === '/admin') {
      const params = new URLSearchParams(locationToLoad.search)
      const tab = params.get('tab') || 'notices'
      path = '/admin/' + (['notices','classes','albums','events','members'].includes(tab) ? tab : 'notices') + '/' +
        (/^[1-9]\d{0,5}$/.test(params.get('page') || '') ? params.get('page') : '1')
      const eventId = params.get('event')
      if (tab === 'events' && eventId && /^[a-f0-9-]{36}$/.test(eventId)) path += '/' + eventId
    }
    inFlightView.current?.abort()
    const request = new AbortController()
    inFlightView.current = request
    const sequence = ++revision.current
    try {
      const { account: next, state: data } = await api<{ account: typeof account; state: AppState | null }>(
        'view?path=' + encodeURIComponent(path), undefined, request.signal,
      )
      if (sequence !== revision.current) return
      setViewFailed(false)
      const destination = latestLocation.current
      const commit = () => setView({ account: next, state: data ?? empty, location: destination })
      const previous = lastAccount.current
      lastAccount.current = next
      if (next.stage === previous.stage && next.session?.userId === previous.session?.userId &&
          next.session?.role === previous.session?.role) startTransition(commit)
      else commit()
    } catch {
      if (sequence !== revision.current || request.signal.aborted) return
      setViewFailed(true)
    }
  }, [])
  useEffect(() => {
    void refresh()
    const check = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const cancel = () => inFlightView.current?.abort()
    window.addEventListener('pagehide', cancel)
    document.addEventListener('visibilitychange', check)
    return () => {
      revision.current++
      cancel()
      window.removeEventListener('pagehide', cancel)
      document.removeEventListener('visibilitychange', check)
    }
  }, [refresh, pathname, adminQuery])
  const run = async (path: string, body: unknown) => {
    try {
      setError('')
      await api(path, body)
      await refresh()
      return true
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof TypeError) ? reason.message : '연결 상태를 확인한 뒤 다시 눌러 주세요.')
      return false
    }
  }
  const perform = async (path: string, body: unknown) => {
    await run(path, body)
  }
  const user = state.members.find((m) => m.id === account.session?.userId) ?? null
  const value: AppStoreValue = {
    state,
    ...account,
    currentUser: user,
    mode: 'server',
    busy: false,
    initialized: view.location !== null,
    viewLocation: view.location?.pathname === pathname ? location : view.location ?? undefined,
    error,
    needsOnboarding: account.stage === 'onboarding',
    clearError: () => setError(''),
    resetDemo: () => {},
    setDemoRole: () => {},
    login: async () => {
      window.location.assign('/api/auth/kakao')
      return false
    },
    register: (input) => run(input.staffSignup ? 'register-staff' : 'register', { familyName: input.familyName, givenName: input.givenName, company: input.company, position: input.position, shareWork: input.shareWork, ...(input.staffSignup ? {} : { cohort: input.cohort }), agreed: true }),
    withdrawSelf: async () => {
      const ok = await run('withdrawSelf', { confirmed: true })
      if (ok) await currentPushSubscription().then(s => s?.unsubscribe()).catch(() => {})
      return ok
    },
    logout: async () => {
      const loggedOut = await run('logout', {})
      if (loggedOut) {
        await currentPushSubscription()
          .then((s) => s?.unsubscribe())
          .catch(() => {})
      }
      return loggedOut
    },
    markNotificationRead: (id) => perform('seen', { id }),
    markAllNotificationsRead: () => perform('seen', {}),
    openNotice: (id) => perform('read', { id }),
    acknowledgeNotice: (id) => perform('ack', { id }),
    submitEvent: (item) => run('submitEvent', { item }),
    toggleEventJoin: (id) => perform('join', { id }),
    reviewEventParticipation: (id, userId, approve) => perform('participation', { id, userId, approve }),
    reviewEvent: (id, approve) => perform('reviewEvent', { id, approve }),
    grantAdmin: (id) => run('grantAdmin', { id }),
    approveMember: (id) => perform('memberStatus', { id, status: 'active' }),
    suspendMember: (id, suspended) => perform('memberStatus', { id, status: suspended ? 'suspended' : 'active' }),
    withdrawMember: (id) => run('memberStatus', { id, status: 'withdrawn' }),
    saveNotice: (item, id) => run('saveNotice', { item, id }),
    saveClass: async (item, id, file) => {
      if (!file) return run('saveClass', { item, id })
      try {
        let upload = uploads.current.get(file)
        if (!upload || Date.now() - upload.started > 55 * 60000) {
          const { uploadId } = await api<{uploadId: string}>('beginClassFile', { size: file.size })
          upload = { uploadId, sent: 0, started: Date.now() }
          uploads.current.set(file, upload)
        }
        const partSize = 2000000
        while (upload.sent * partSize < file.size) {
          const start = upload.sent * partSize
          const base64 = await encodeFile(file.slice(start, start + partSize))
          await api('classFilePart', { uploadId: upload.uploadId, part: upload.sent, base64 })
          upload.sent++
        }
        const ok = await run('finishClassFile', { item, id, uploadId: upload.uploadId, name: file.name })
        if (ok) uploads.current.delete(file)
        return ok
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : '파일을 읽지 못했습니다.')
        return false
      }
    },
    saveAlbum: (item, id) => run('saveAlbum', { item, id }),
    sendNotification: (input) => run('notify', input),
    enablePushNotifications: async () => {
      try {
        const setup = await subscribeToPush(user!.id)
        if (!setup.ok) return setup
        await api('subscribe', setup.subscription)
        return { ok: true, message: setup.message }
      } catch {
        return { ok: false, message: '푸시 구독을 등록하지 못했습니다.' }
      }
    },
    disablePushNotifications: async () => {
      try {
        const sub = await currentPushSubscription()
        if (sub) {
          await api('unsubscribe', { endpoint: sub.endpoint })
          await sub.unsubscribe()
        }
        return { ok: true, message: '이 기기의 알림을 껐습니다.' }
      } catch {
        return { ok: false, message: '알림 해제를 다시 시도해 주세요.' }
      }
    },
    updatePrivacy: (p) => run('privacy', p),
    updateProfile: (p) => run('profile', p),
    updateProfilePhoto: async (file) => {
      try {
        setError('')
        await sendPhoto(file)
        await refresh()
        return true
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : '사진을 올리지 못했습니다.')
        return false
      }
    },
    submitDataRequest: (kind, description) => run('request', { kind, description }),
    completeOnboarding: (p) => run('onboard', { ...p, required: true }),
    updateSettings: (p) => perform('settings', p),
    downloadFile: async (id, filename) => {
      setError('')
      try {
        const response = await fetch('/api/attachment/' + encodeURIComponent(id), { cache: 'no-store' })
        if (!response.ok) {
          const failure = await response.json().catch(() => ({}))
          throw new Error(failure.error || '자료를 내려받지 못했습니다.')
        }
        const url = URL.createObjectURL(await response.blob())
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 60000)
      } catch (reason) {
        setError(reason instanceof Error && !(reason instanceof TypeError) ? reason.message : '연결 상태를 확인하고 다시 눌러 주세요.')
      }
    },
    deleteContent: (kind, id) => run('deleteContent', { kind, id }),
    deleteAlbumPhotos: (album, ids) => run('deleteAlbumPhotos', { album, ids }),
    uploadPhotos: async (album, files, progress) => {
      let uploaded = 0
      const failed: { file: File; reason: string }[] = []
      for (const [i, file] of files.entries()) {
        try {
          if (i >= maxAlbumSelection) throw new Error('한 번에 ' + maxAlbumSelection + '장까지 올릴 수 있습니다.')
          await sendPhoto(file, album)
          uploaded++
        } catch (e) {
          failed.push({file, reason: e instanceof Error ? e.message : '업로드 오류'})
        }
        progress?.(i + 1, files.length, file.name)
      }
      await refresh()
      return { uploaded, failed }
    },
  }
  if (viewFailed) return <main className="page"><p role="alert">화면을 불러오지 못했습니다. 연결 상태를 확인해 주세요.</p><button className="primary-button" onClick={() => void refresh()}>다시 시도</button></main>
  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>
}
