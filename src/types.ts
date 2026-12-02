export type Role = 'member' | 'content_admin' | 'super_admin'
export type MemberStatus = 'invited' | 'pending' | 'active' | 'suspended' | 'alumni' | 'withdrawn'

export interface PrivacySettings {
  phone: 'members' | 'all_members' | 'admins' | 'hidden'
  email: 'members' | 'all_members' | 'admins' | 'hidden'
  company: 'members' | 'all_members' | 'admins' | 'hidden'
}

export interface Member {
  id: string
  name: string
  familyName?: string
  givenName?: string
  cohort: string
  company: string
  position: string
  phone: string
  email: string
  bio: string
  tags: string[]
  role: Role
  status: MemberStatus
  joinedAt: string
  privacy: PrivacySettings
  isStaff?: boolean
  initials: string
  accent: string
  avatarUrl?: string
}

export interface Notice {
  id: string
  title: string
  body: string
  category: '긴급' | '학사' | '행사' | '일반'
  author: string
  publishedAt: string
  isPinned: boolean
  requiresAck: boolean
  attachment?: string
  attachmentFileId?: string
  attachmentSizeBytes?: number
  attachmentMimeType?: string
  target: string
  read: boolean
  acknowledged: boolean
  acknowledgedCount?: number
  acknowledgementTargetCount?: number
  status?: 'draft' | 'scheduled' | 'published' | 'archived'
}

export interface ClassSession {
  cohort?: string
  id: string
  title: string
  date: string
  startsAt: string
  endsAt: string
  place: string
  instructor: string
  status: 'scheduled' | 'changed' | 'cancelled'
  description: string
  material?: { name: string; size: string; type: string; fileId?: string }
}

export interface CommunityEvent {
  id: string
  title: string
  host: string
  date: string
  time: string
  place: string
  description: string
  category: '네트워킹' | '세미나' | '문화' | '경조사'
  status: 'pending_review' | 'published' | 'rejected' | 'archived'
  attendees: number
  capacity?: number
  target?: string
  externalUrl?: string
  createdBy: string
  participation?: 'pending_review' | 'confirmed' | 'waitlisted' | 'rejected' | 'cancelled'
}

export interface EventParticipationRequest {
  attendeeName?: string
  attendeeCohort?: string
  eventId: string
  userId: string
  status: 'pending_review' | 'confirmed' | 'waitlisted' | 'rejected' | 'cancelled'
  requestedAt: string
}

export interface NotificationItem {
  id: string
  type: 'notice' | 'class' | 'event' | 'account' | 'system'
  title: string
  body: string
  createdAt: string
  read: boolean
  href: string
}

export interface Album {
  numberLabel?: string
  author?: string
  id: string
  title: string
  date?: string
  cohort: string
  cover: string
  count: number
  description: string
  status?: 'draft' | 'published' | 'archived'
}

export interface AuditLog {
  id: string
  actor: string
  action: string
  target: string
  createdAt: string
  level: 'info' | 'warning'
}

export interface DataRequest {
  id: string
  requestType: 'access' | 'correction' | 'deletion' | 'restriction' | 'export'
  description: string
  status: 'received' | 'in_progress' | 'completed' | 'rejected'
  createdAt: string
}

export interface AppSettings {
  serviceName: string
  noticePush: boolean
  classPush: boolean
  eventPush: boolean
}

export interface AppState {
  audienceCohorts?: string[]
  directoryCohorts?: string[]
  managementHasNext?: boolean
  members: Member[]
  notices: Notice[]
  classes: ClassSession[]
  events: CommunityEvent[]
  eventParticipationRequests: EventParticipationRequest[]
  unreadCount?: number
  notifications: NotificationItem[]
  albums: Album[]
  audits: AuditLog[]
  dataRequests: DataRequest[]
  settings: AppSettings
}
