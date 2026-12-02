import { avatarText, nameParts } from '../lib/memberName.mjs'
import { X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { Member, MemberStatus, Role } from '../types'

function ProfileImage({ src, fallback }: { src: string; fallback: string }) {
  const [failed, setFailed] = useState(false)
  return failed ? fallback : <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
}

export function Avatar({ member, size = 'md' }: { member: Pick<Member, 'name' | 'familyName' | 'givenName' | 'accent' | 'avatarUrl'>; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const text = avatarText(nameParts(member.name, member).givenName)
  return <span className={`avatar avatar-${size}${text.length > 2 ? ' avatar-long-name' : ''}`} style={{ '--avatar-color': member.accent } as React.CSSProperties} aria-label={`${member.name} 프로필`}>{member.avatarUrl ? <ProfileImage key={member.avatarUrl} src={member.avatarUrl} fallback={text} /> : text}</span>
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}

export function SectionHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="section-header">
      <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      {action}
    </div>
  )
}

export function StatCard({ icon: Icon, label, value, helper, tone = 'crimson' }: { icon: LucideIcon; label: string; value: string | number; helper?: string; tone?: 'crimson' | 'gold' | 'navy' | 'green' }) {
  return (
    <article className={`stat-card tone-${tone}`}>
      <span className="stat-icon"><Icon size={20} aria-hidden="true" /></span>
      <div><p>{label}</p><strong>{value}</strong>{helper && <small>{helper}</small>}</div>
    </article>
  )
}

export function StatusBadge({ status }: { status: MemberStatus | Role | 'scheduled' | 'changed' | 'cancelled' | 'pending_review' | 'published' | 'rejected' | 'archived' | string }) {
  const labels: Record<string, string> = {
    invited: '초대', active: '활성', pending: '승인 대기', suspended: '정지', alumni: '수료', withdrawn: '탈퇴',
    member: '일반 원우', content_admin: '교직원', super_admin: '교직원',
    draft: '임시 저장', scheduled: '예약', changed: '변경', cancelled: '취소', pending_review: '승인 대기', confirmed: '참석 확정', waitlisted: '대기 명단', published: '게시', rejected: '반려', archived: '보관',
  }
  return <span className={`badge badge-${status}`}>{labels[status] ?? status}</span>
}

export function useDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog || !open) return
    const trigger = document.activeElement
    const scroll = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.showModal()
    return () => {
      dialog.close()
      document.body.style.overflow = scroll
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [open])
  return ref
}

export function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useDialog(true)
  const titleId = useId()
  return (
    <dialog ref={ref} className="modal-backdrop" aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className={`modal ${wide ? 'modal-wide' : ''}`}>
        <header><h2 id={titleId}>{title}</h2><button className="icon-button" onClick={onClose} aria-label="닫기"><X size={20} /></button></header>
        <div className="modal-content">{children}</div>
      </section>
    </dialog>
  )
}

export function EmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return <div className="empty-state"><Icon size={30} aria-hidden="true" /><h3>{title}</h3><p>{description}</p></div>
}

export function Progress({ value, max = 100, label }: { value: number; max?: number; label?: string }) {
  const percent = Math.min(100, Math.round((value / max) * 100))
  return <div className="progress-wrap">{label && <div className="progress-label"><span>{label}</span><strong>{percent}%</strong></div>}<div className="progress"><span style={{ width: `${percent}%` }} /></div></div>
}
