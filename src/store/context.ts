import { createContext, useContext } from 'react'
import type { Location } from 'react-router-dom'
import type {
  Album,
  AppSettings,
  AppState,
  ClassSession,
  CommunityEvent,
  DataRequest,
  Member,
  Notice,
  PrivacySettings,
  Role,
} from '../types'
export interface Session {
  userId: string
  role: Role
}

export interface AppStoreValue {
  state: AppState
  session: Session | null
  currentUser: Member | null
  viewLocation?: Location
  initialized: boolean
  busy: boolean
  needsOnboarding: boolean
  error: string
  mode: 'local' | 'server'
  stage?: string
  clearError: () => void
  login: (email: string, password: string) => Promise<boolean>
  register: (input: {
    familyName: string
    givenName: string
    email: string
    password: string
    company: string
    shareWork?: boolean
    position?: string
    staffSignup?: boolean
    cohort: string
  }) => Promise<boolean>
  logout: () => Promise<boolean>
  withdrawSelf: () => Promise<boolean>
  resetDemo: () => void
  setDemoRole: (role: Role) => void
  markNotificationRead: (id: string) => Promise<void>
  markAllNotificationsRead: () => Promise<void>
  openNotice: (id: string) => Promise<void>
  acknowledgeNotice: (id: string) => Promise<void>
  submitEvent: (event: Omit<CommunityEvent, 'id' | 'status' | 'attendees' | 'createdBy'>) => Promise<boolean>
  toggleEventJoin: (id: string) => Promise<void>
  reviewEventParticipation: (eventId: string, userId: string, approve: boolean) => Promise<void>
  reviewEvent: (id: string, approve: boolean) => Promise<void>
  grantAdmin: (id: string) => Promise<boolean>
  approveMember: (id: string) => Promise<void>
  suspendMember: (id: string, suspended: boolean) => Promise<void>
  withdrawMember: (id: string) => Promise<boolean>
  saveNotice: (notice: Omit<Notice, 'id' | 'read' | 'acknowledged'>, id?: string) => Promise<boolean>
  saveClass: (classSession: Omit<ClassSession, 'id' | 'material'>, id?: string, file?: File) => Promise<boolean>
  saveAlbum: (album: Omit<Album, 'id' | 'count' | 'cover'>, id?: string) => Promise<boolean>
  sendNotification: (input: {
    target: 'all' | 'cohort' | 'admins'
    type: string
    title: string
    body: string
  }) => Promise<boolean>
  enablePushNotifications: () => Promise<{ ok: boolean; message: string }>
  disablePushNotifications: () => Promise<{ ok: boolean; message: string }>
  updatePrivacy: (privacy: PrivacySettings) => Promise<boolean>
  updateProfile: (
    profile: Pick<Member, 'familyName' | 'givenName' | 'cohort' | 'company' | 'position' | 'phone' | 'email' | 'bio' | 'tags'>,
  ) => Promise<boolean>
  updateProfilePhoto: (file: File) => Promise<boolean>
  submitDataRequest: (requestType: DataRequest['requestType'], description: string) => Promise<boolean>
  completeOnboarding: (choices: { contactSharing: boolean; marketing: boolean }) => Promise<boolean>
  updateSettings: (settings: Partial<AppSettings>) => Promise<void>
  downloadFile: (fileId: string, filename: string) => Promise<void>
  deleteContent: (kind: 'notice' | 'class' | 'album', id: string) => Promise<boolean>
  deleteAlbumPhotos: (album: string, ids: string[]) => Promise<boolean>
  uploadPhotos: (
    albumId: string,
    files: File[],
    onProgress?: (done: number, total: number, name: string) => void,
  ) => Promise<{ uploaded: number; failed: { file: File; reason: string }[] }>
}

export const AppStoreContext = createContext<AppStoreValue | null>(null)
export function useAppStore() {
  const store = useContext(AppStoreContext)
  if (!store) throw new Error('Missing AppStoreProvider')
  return store
}
