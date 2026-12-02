import { maxAlbumSelection } from '../lib/albumUpload'
import { avatarText, displayName } from '../lib/memberName.mjs'
import { useState, useEffect, type ReactNode } from 'react'
import { AppStoreContext, type AppStoreValue, type Session } from './context'
import { seedState } from '../data/seed'
import { optimizePhoto } from '../lib/images'
import type { AppState, Member, DataRequest } from '../types'
const STATE_KEY = 'ku-executive-demo-state-v1'
const SESSION_KEY = 'ku-executive-demo-session-v1'
function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    if (!raw) return seedState
    const parsed = JSON.parse(raw) as Partial<AppState>
    return {
      ...seedState,
      ...parsed,
      eventParticipationRequests: parsed.eventParticipationRequests ?? seedState.eventParticipationRequests,
      dataRequests: parsed.dataRequests ?? [],
      settings: { ...seedState.settings, ...(parsed.settings ?? {}) },
    }
  } catch {
    return seedState
  }
}

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, mutate] = useState(loadState)
  const [session, setSession] = useState(loadSession)
  const [error, setError] = useState('')
  const currentUser = state.members.find((m) => m.id === session?.userId) ?? null
  useEffect(() => {
    localStorage.setItem(STATE_KEY, JSON.stringify(state))
  }, [state])
  useEffect(() => {
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else sessionStorage.removeItem(SESSION_KEY)
  }, [session])
  const value: AppStoreValue = {
    state,
    session,
    currentUser,
    error,
    mode: 'local',
    initialized: true,
    busy: false,
    needsOnboarding: false,
    clearError: () => setError(''),
    login: async (email, password) => {
      if (!email.trim() || password.length < 4) return false
      setSession({ userId: 'm1', role: 'super_admin' })
      return true
    },
    register: async (input) => {
      setError('')
      const familyName = input.familyName.trim()
      const givenName = input.givenName.trim()
      const name = displayName(familyName, givenName)
      const email = input.email.trim().toLowerCase()
      const company = input.company.trim()
      const cohort = input.cohort.trim()
      if (!familyName || !givenName || name.length > 60 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || input.password.length < 8 || !cohort)
        return false
      const member: Member = {
        id: `m${Date.now()}`,
        name,
        familyName,
        givenName,
        cohort,
        company,
        position: input.position ?? '',
        phone: '',
        email,
        bio: '',
        tags: [],
        role: 'member',
        status: 'active',
        joinedAt: new Date().toISOString().slice(0, 10),
        privacy: { phone: 'hidden', email: 'admins', company: 'members' },
        initials: avatarText(givenName),
        accent: '#7c121b',
      }
      mutate((previous) => ({ ...previous, members: [member, ...previous.members] }))
      setSession({userId: member.id, role: member.role})
      return true
    },
    withdrawSelf: async () => {
      if (!currentUser) return false
      if (session?.role === 'super_admin' && !state.members.some(member => member.id !== currentUser.id && member.role === 'super_admin' && ['active','alumni'].includes(member.status))) {
        setError('현재 교직원 계정이 하나뿐입니다. 다른 회원에게 교직원 권한을 부여한 뒤 탈퇴해 주세요.')
        return false
      }
      mutate(previous => ({ ...previous, members: previous.members.map(member =>
        member.id === currentUser.id ? { ...member, status: 'withdrawn' } : member) }))
      setSession(null)
      return true
    },
    logout: async () => { setSession(null); return true },
    resetDemo: () => mutate(seedState),
    setDemoRole: (role) => {
      setSession((previous) => ({ userId: previous?.userId ?? 'm1', role }))
    },
    markNotificationRead: async (id) => {
      mutate((previous) => ({
        ...previous,
        notifications: previous.notifications.map((item) => (item.id === id ? { ...item, read: true } : item)),
      }))
    },
    markAllNotificationsRead: async () => {
      mutate((previous) => ({
        ...previous,
        notifications: previous.notifications.map((item) => ({ ...item, read: true })),
      }))
    },
    openNotice: async (id) => {
      mutate((previous) => ({
        ...previous,
        notices: previous.notices.map((item) => (item.id === id ? { ...item, read: true } : item)),
      }))
    },
    acknowledgeNotice: async (id) => {
      mutate((previous) => ({
        ...previous,
        notices: previous.notices.map((item) =>
          item.id === id
            ? {
                ...item,
                read: true,
                acknowledged: true,
                acknowledgedCount: item.acknowledged
                  ? item.acknowledgedCount
                  : (item.acknowledgedCount ?? 0) + 1,
              }
            : item,
        ),
      }))
    },
    submitEvent: async (event) => {
      const optimisticId = `e${Date.now()}`
      const optimistic = {
        ...event,
        id: optimisticId,
        status: 'published' as const,
        attendees: 0,
        createdBy: session?.userId ?? 'm1',
      }
      mutate((previous) => ({
        ...previous,
        events: [optimistic, ...previous.events],
      }))
      return true
    },
    toggleEventJoin: async (id) => {
      const target = state.events.find((item) => item.id === id)
      if (!target || target.status !== 'published') return
      const cancelling = ['pending_review', 'confirmed', 'waitlisted'].includes(target.participation ?? '')
      mutate((previous) => ({
        ...previous,
        events: previous.events.map((item) =>
          item.id === id
            ? {
                ...item,
                participation: cancelling ? 'cancelled' : 'pending_review',
                attendees: Math.max(
                  0,
                  item.attendees + (cancelling && item.participation === 'confirmed' ? -1 : 0),
                ),
              }
            : item,
        ),
        eventParticipationRequests: cancelling
          ? previous.eventParticipationRequests.map((item) =>
              item.eventId === id && item.userId === session?.userId ? { ...item, status: 'cancelled' } : item,
            )
          : [
              ...previous.eventParticipationRequests.filter(
                (item) => item.eventId !== id || item.userId !== session?.userId,
              ),
              {
                eventId: id,
                userId: session?.userId ?? 'm1',
                status: 'pending_review',
                requestedAt: new Date().toISOString(),
              },
            ],
      }))
    },
    reviewEventParticipation: async (eventId, userId, approve) => {
      const targetEvent = state.events.find((item) => item.id === eventId)
      const request = state.eventParticipationRequests.find(
        (item) => item.eventId === eventId && item.userId === userId,
      )
      if (!targetEvent || targetEvent.createdBy !== session?.userId || request?.status !== 'pending_review')
        return
      let nextStatus: 'confirmed' | 'waitlisted' | 'rejected' = approve
        ? targetEvent.capacity && targetEvent.attendees >= targetEvent.capacity
          ? 'waitlisted'
          : 'confirmed'
        : 'rejected'
      mutate((previous) => ({
        ...previous,
        events: previous.events.map((item) =>
          item.id === eventId
            ? {
                ...item,
                attendees: item.attendees + (nextStatus === 'confirmed' ? 1 : 0),
              }
            : item,
        ),
        eventParticipationRequests: previous.eventParticipationRequests.map((item) =>
          item.eventId === eventId && item.userId === userId ? { ...item, status: nextStatus } : item,
        ),
        audits: [
          {
            id: `l${Date.now()}`,
            actor: currentUser?.name ?? '행사 작성자',
            action: approve ? '참석 승인' : '참석 반려',
            target: targetEvent.title,
            createdAt: new Date().toISOString(),
            level: approve ? 'info' : 'warning',
          },
          ...previous.audits,
        ],
      }))
    },
    reviewEvent: async (id, approve) => {
      mutate((previous) => ({
        ...previous,
        events: previous.events.map((item) =>
          item.id === id ? { ...item, status: approve ? 'published' : 'rejected' } : item,
        ),
        audits: [
          {
            id: `l${Date.now()}`,
            actor: currentUser?.name ?? '교직원',
            action: approve ? '행사 승인' : '행사 반려',
            target: previous.events.find((item) => item.id === id)?.title ?? id,
            createdAt: new Date().toISOString(),
            level: approve ? 'info' : 'warning',
          },
          ...previous.audits,
        ],
      }))
    },
    grantAdmin: async (id) => {
      const member = state.members.find(item => item.id === id)
      if (session?.role !== 'super_admin' || !member || !['active','alumni'].includes(member.status)) return false
      mutate(previous => ({ ...previous, members: previous.members.map(item => item.id === id ? { ...item, role: 'super_admin' } : item) }))
      return true
    },
    approveMember: async (id) => {
      mutate((previous) => ({
        ...previous,
        members: previous.members.map((item) => (item.id === id ? { ...item, status: 'active' } : item)),
        audits: [
          {
            id: `l${Date.now()}`,
            actor: currentUser?.name ?? '교직원',
            action: '회원 승인',
            target: previous.members.find((item) => item.id === id)?.name ?? id,
            createdAt: new Date().toISOString(),
            level: 'info',
          },
          ...previous.audits,
        ],
      }))
    },
    suspendMember: async (id, suspended) => {
      const nextStatus = suspended ? 'suspended' : 'active'
      mutate((previous) => ({
        ...previous,
        members: previous.members.map((item) => (item.id === id ? { ...item, status: nextStatus } : item)),
        audits: [
          {
            id: `l${Date.now()}`,
            actor: currentUser?.name ?? '교직원',
            action: '회원 상태 변경',
            target: previous.members.find((item) => item.id === id)?.name ?? id,
            createdAt: new Date().toISOString(),
            level: 'warning',
          },
          ...previous.audits,
        ],
      }))
    },
    withdrawMember: async (id) => {
      const member = state.members.find((item) => item.id === id)
      if (!member || member.id === session?.userId || member.role !== 'member') return false
      mutate((previous) => ({
        ...previous,
        members: previous.members.map((item) => (item.id === id ? { ...item, status: 'withdrawn' } : item)),
        audits: [
          {
            id: `l${Date.now()}`,
            actor: currentUser?.name ?? '교직원',
            action: '회원 탈퇴',
            target: member.name,
            createdAt: new Date().toISOString(),
            level: 'warning',
          },
          ...previous.audits,
        ],
      }))
      return true
    },
    saveNotice: async (notice, id) => {
      if (!session) return false
      const optimisticId = id ?? `n${Date.now()}`
      const action = id ? (notice.status === 'archived' ? '공지 보관' : '공지 수정') : '공지 작성'
      mutate((previous) => ({
        ...previous,
        notices: id
          ? previous.notices.map((item) => (item.id === id ? { ...item, ...notice } : item))
          : [{ ...notice, id: optimisticId, read: true, acknowledged: false }, ...previous.notices],
        audits: [
          {
            id: `l${Date.now()}`,
            actor: currentUser?.name ?? '교직원',
            action,
            target: notice.title,
            createdAt: new Date().toISOString(),
            level: notice.status === 'archived' ? 'warning' : 'info',
          },
          ...previous.audits,
        ],
      }))
      return true
    },
    saveClass: async (classSession, id) => {
      if (!session) return false
      let classId = id ?? `c${Date.now()}`
      mutate((previous) => ({
        ...previous,
        classes: id
          ? previous.classes.map((item) => (item.id === id ? { ...item, ...classSession } : item))
          : [...previous.classes, { ...classSession, id: classId }].sort((a, b) =>
              a.date.localeCompare(b.date),
            ),
        audits: [
          {
            id: `l${Date.now()}`,
            actor: currentUser?.name ?? '교직원',
            action: id ? '수업 수정' : '수업 등록',
            target: classSession.title,
            createdAt: new Date().toISOString(),
            level: classSession.status === 'cancelled' ? 'warning' : 'info',
          },
          ...previous.audits,
        ],
      }))
      return true
    },
    saveAlbum: async (album, id) => {
      if (!session) return false
      let albumId = id ?? `a${Date.now()}`
      mutate((previous) => ({
        ...previous,
        albums: id
          ? previous.albums.map((item) => (item.id === id ? { ...item, ...album } : item))
          : [{ ...album, id: albumId, count: 0, cover: '/demo/entrance.jpg' }, ...previous.albums],
        audits: [
          {
            id: `l${Date.now()}`,
            actor: currentUser?.name ?? '교직원',
            action: id ? '앨범 수정' : '앨범 생성',
            target: album.title,
            createdAt: new Date().toISOString(),
            level: album.status === 'archived' ? 'warning' : 'info',
          },
          ...previous.audits,
        ],
      }))
      return true
    },
    sendNotification: async (input) => {
      if (!session) return false
      const optimisticId = `p${Date.now()}`
      const includeSelf = input.target === 'all' || input.target === 'cohort' || session.role !== 'member'
      if (includeSelf)
        mutate((previous) => ({
          ...previous,
          notifications: [
            {
              id: optimisticId,
              type: 'system',
              title: input.title,
              body: input.body,
              createdAt: new Date().toISOString(),
              read: false,
              href: '/app/notifications',
            },
            ...previous.notifications,
          ],
          audits: [
            {
              id: `l${Date.now()}`,
              actor: currentUser?.name ?? '교직원',
              action: '알림 발송',
              target: input.title,
              createdAt: new Date().toISOString(),
              level: 'info',
            },
            ...previous.audits,
          ],
        }))
      return true
    },
    enablePushNotifications: async () => ({
      ok: false,
      message: '체험 화면에서는 푸시 알림을 켤 수 없습니다.',
    }),
    disablePushNotifications: async () => ({ ok: false, message: '등록된 기기가 없습니다.' }),
    updatePrivacy: async (privacy) => {
      if (!session) return false
      mutate((previous) => ({
        ...previous,
        members: previous.members.map((member) =>
          member.id === session.userId ? { ...member, privacy } : member,
        ),
      }))
      return true
    },
    updateProfile: async (profile) => {
      if (!session) return false
      mutate((previous) => ({
        ...previous,
        members: previous.members.map((member) =>
          member.id === session.userId ? {
            ...member, ...profile,
            ...(profile.familyName && profile.givenName ? { name: displayName(profile.familyName, profile.givenName), initials: avatarText(profile.givenName) } : {})
          } : member,
        ),
      }))
      return true
    },
    updateProfilePhoto: async (file) => {
      if (!session) return false
      try {
        const thumbnail = await optimizePhoto(file, 'profile')
        const avatarUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.onerror = () => reject(new Error('프로필 사진을 읽지 못했습니다.'))
          reader.readAsDataURL(thumbnail)
        })
        mutate((previous) => ({
          ...previous,
          members: previous.members.map((member) =>
            member.id === session.userId ? { ...member, avatarUrl } : member,
          ),
        }))
        return true
      } catch {
        return false
      }
    },
    submitDataRequest: async (requestType, description) => {
      if (!session || !description.trim()) return false
      let id = crypto.randomUUID() as string
      const item: DataRequest = {
        id,
        requestType,
        description,
        status: 'received',
        createdAt: new Date().toISOString(),
      }
      mutate((previous) => ({ ...previous, dataRequests: [item, ...previous.dataRequests] }))
      return true
    },
    completeOnboarding: async () => true,
    updateSettings: async (settings) =>
      mutate((previous) => ({ ...previous, settings: { ...previous.settings, ...settings } })),
    downloadFile: async () => setError('체험 화면에서는 파일을 내려받을 수 없습니다.'),
    deleteContent: async (kind, id) => {
      if (session?.role !== 'super_admin') return false
      const key = {notice:'notices',class:'classes',album:'albums'}[kind] as 'notices'|'classes'|'albums'
      if (!state[key].some(item=>item.id===id)) return false
      mutate(previous=>({...previous, [key]:previous[key].filter(item=>item.id!==id),
        notifications:previous.notifications.filter(n=>n.href!=='/app/'+key+'/'+id && n.href!=='/app/gallery?album='+id)}))
      return true
    },
    deleteAlbumPhotos: async () => false,
    uploadPhotos: async (albumId, files, onProgress) => {
      if (!session || files.length === 0) return { uploaded: 0, failed: [] }
      let uploaded = 0
      const failed: { file: File; reason: string }[] = []
      for (const [index, file] of files.entries()) {
        try {
          if (index >= maxAlbumSelection) throw new Error('한 번에 ' + maxAlbumSelection + '장까지 올릴 수 있습니다.')
          await optimizePhoto(file, 'album')
          uploaded += 1
          mutate((previous) => ({
            ...previous,
            albums: previous.albums.map((album) =>
              album.id === albumId ? { ...album, count: album.count + 1 } : album,
            ),
          }))
        } catch (e) {
          failed.push({file, reason: e instanceof Error ? e.message : '업로드 오류'})
        }
        onProgress?.(index + 1, files.length, file.name)
      }
      return { uploaded, failed }
    },
  }

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>
}
