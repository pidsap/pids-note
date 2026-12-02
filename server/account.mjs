import { active, requireValue } from './db.mjs'

import { parseCohort, parseNameParts } from './member-identity.mjs'

export async function validStaffInvitation(db, invitation) {
  if (typeof invitation !== 'string' || !/^[A-Za-z0-9_-]{64}$/.test(invitation)) return false
  const { rowCount } = await db.query('select 1 from community.staff_signup_link where secret=$1', [invitation])
  return rowCount === 1
}

export function accountView(user) {
  if (!user) return { session: null, stage: 'login' }
  if (!active(user) && user.status !== 'registering') return { session: null, stage: user.status }
  return {
    stage: user.consent ? 'ready' : 'onboarding',
    session: { userId: user.id, role: user.role },
  }
}
export async function accountAction(db, user, action, body, invitation) {
  requireValue(user, 401)
  if (action === 'register' || action === 'register-staff') {
    if (action === 'register-staff' && (active(user) || user.status === 'registering') && user.profile.isStaff === true) return {}
    requireValue(user.status === 'new' && body.agreed === true)
    const cohort = action === 'register-staff' ? '' : parseCohort(body.cohort)
    const { name, parts } = body.familyName !== undefined || body.givenName !== undefined
      ? parseNameParts(body) : { name: typeof body.name === 'string' ? body.name.trim() : '', parts: {} }
    requireValue(name.length >= 2 && name.length <= 60)
    for (const key of ['company', 'position']) {
      requireValue(typeof body[key] === 'string' && body[key].trim() && body[key].trim().length <= 100, 400, '소속과 직책을 입력해 주세요.')
      parts[key] = body[key].trim()
    }
    const isStaff = action === 'register-staff'
    requireValue(!body.staffSignup || isStaff, 403)
    if (isStaff) requireValue(await validStaffInvitation(db, invitation), 403, '교직원 초대 링크가 만료되었거나 올바르지 않습니다.')
    const updated = await db.query("update members set name=$1,cohort=$2,status='registering',privacy=privacy || jsonb_build_object('company',$6::text),profile=profile || $5::jsonb || jsonb_build_object('isStaff',$4::boolean) where id=$3 and status='new'", [
      name,
      cohort,
      user.id,
      isStaff,
      parts,
      body.shareWork === true ? (isStaff ? 'all_members' : 'members') : 'hidden',
    ])
    requireValue(updated.rowCount === 1, 409)
    if (isStaff) {
      const { rows: [result] } = await db.query('select community.activate_staff($1,$2) as ok', [user.digest, invitation])
      requireValue(result.ok, 403)
    }
    await db.query(
      "insert into audits(actor,action,target) values ($1::uuid,'회원 가입 및 약관 v1 동의',($1::uuid)::text)",
      [user.id],
    )
    return {}
  }
  requireValue(active(user) || (action === 'onboard' && user.status === 'registering'), 403)
  if (action === 'withdrawSelf') {
    requireValue(body.confirmed === true && body.id === undefined)
    // Serialize departures so two administrators cannot each leave the other as the last administrator.
    await db.query('select pg_advisory_xact_lock(92345815)')
    const { rows: [current] } = await db.query('select role,status from members where id=$1 for update', [user.id])
    requireValue(active(current), 409)
    if (current.role === 'super_admin') {
      const successor = await db.query("select 1 from members where id<>$1 and role='super_admin' and status in ('active','alumni') and consent is not null limit 1", [user.id])
      requireValue(successor.rowCount, 409, '현재 교직원 계정이 하나뿐입니다. 회원·권한 관리에서 다른 회원에게 교직원 권한을 부여한 뒤 탈퇴해 주세요.')
    }
    await db.query("update members set status='withdrawn' where id=$1", [user.id])
    await db.query('delete from sessions where member_id=$1', [user.id])
    await db.query("insert into audits(actor,action,target) values ($1::uuid,'본인 탈퇴',($1::uuid)::text)", [user.id])
    return {}
  }
  if (action === 'onboard') {
    requireValue(
      body.required === true && typeof body.contactSharing === 'boolean' && typeof body.marketing === 'boolean',
      400, '필수 동의와 선택 항목을 확인해 주세요.',
    )
    // A retry after a lost response must preserve the original consent and privacy choices.
    if (user.consent) return {}
    await db.query(
      `update members set status=case when status='registering' then 'active' else status end, consent=jsonb_build_object('version',1,'at',now(),'required',true,'marketing',$2::boolean,'contactSharing',$3::boolean),
      privacy=privacy || jsonb_build_object('email',$4::text,'phone',$4::text) where id=$1 and status in ('registering','active','alumni') and consent is null`,
      [user.id, body.marketing, body.contactSharing, body.contactSharing ? 'members' : 'hidden'],
    )
    return {}
  }
  requireValue(false, 404)
}
