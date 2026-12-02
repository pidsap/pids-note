import { admin, authorized, recent, requireValue } from './db.mjs'

import { parseCohort, parseNameParts } from './member-identity.mjs'
import { avatarText, nameParts } from '../src/lib/memberName.mjs'

export function field(body, key, max, required = false) {
  const value = body[key] ?? ''
  requireValue(typeof value === 'string' && value.length <= max && (!required || value.trim()))
  return value.trim()
}
function choice(value, options) {
  requireValue(options.includes(value))
  return value
}
export const visibilitySQL = `(p.cohort='' or p.cohort=$2 or ($3 and p.kind='album')) and
  (p.payload->>'target' is distinct from '관리자' or $3) and
  (p.kind='class' or p.status='published' or (p.kind='event' and p.status='archived') or (p.kind='notice' and p.status='scheduled' and (p.payload->>'publishedAt')::timestamptz<=now()))`
function cohortLabel(cohort) {
  return cohort.replace(/^AMP (?=\d+기$)/, '최고위과정 ')
}
function member(row, user, detail = false, basicOnly = false) {
  const own = row.id === user.id
  const p = row.profile,
    v = basicOnly ? Object.fromEntries(['phone','email','company'].map(key =>
      [key, row.privacy[key] === 'all_members' ? 'all_members'
        : user.role === 'super_admin' && row.privacy[key] === 'admins' ? 'admins' : 'hidden'])) : row.privacy
  const names = nameParts(row.name, p)
  const allowed = (k) => own || v[k] === 'all_members' || v[k] === 'members' || (v[k] === 'admins' && user.role === 'super_admin')
  return {
    id: row.id,
    name: row.name,
    ...names,
    isStaff: row.role === 'super_admin' || p.isStaff === true,
    cohort: cohortLabel(row.cohort),
    status: row.status,
    role: row.role,
    joinedAt: row.joined_at,
    company: allowed('company') ? p.company || '' : '',
    position: allowed('company') ? p.position || '' : '',
    email: detail && allowed('email') ? p.email || '' : '',
    phone: detail && allowed('phone') ? p.phone || '' : '',
    privacy: v,
    bio: detail && !basicOnly ? p.bio || '' : '',
    tags: basicOnly ? [] : p.tags || [],
    initials: avatarText(names.givenName),
    accent: '#78152b',
    avatarUrl: p.avatar ? '/api/photo/' + p.avatar : undefined,
  }
}
export async function directory(db, user, id, query = '', page = 0, manage = false, status = '', cohort = '') {
  authorized(user)
  if (manage) admin(user)
  const management = manage
  const staffOnly = !management && cohort === 'staff'
  const selectedCohort = cohort && !staffOnly ? parseCohort(cohort) : ''
  const staffMember = "(role='super_admin' or profile->>'isStaff'='true')"
  if (status) {
    requireValue(management, 403)
    choice(status, ['active', 'alumni', 'pending', 'suspended', 'withdrawn'])
  }
  const { rows } = await db.query(
    `select id,name,cohort,status,role,joined_at,profile,privacy from members where
    (status in ('active','alumni') or ($2 and status in ('pending','suspended','withdrawn')))
    and (consent is not null or ($2 and status in ('pending','withdrawn','suspended')))
    and (preferences->>'directoryHidden' is distinct from 'true' or $2)
    and ($6::text='' or status=$6) and ($3::uuid is null or id=$3) and (not $8 or ${staffMember})
    and ($7='' or cohort=$7 or (not $2 and ${staffMember}))
    and (name ilike '%'||$4||'%'
      or (${staffMember} and '교직원' ilike '%'||$4||'%')
      or replace(cohort,'AMP ', '최고위과정 ') ilike '%'||$4||'%'
      or (privacy->>'company'='all_members' and
        (profile->>'company' ilike '%'||$4||'%' or profile->>'position' ilike '%'||$4||'%'))
      or (((cohort=$1 and cohort<>'') or $2) and (
        (privacy->>'company'='members' and (profile->>'company' ilike '%'||$4||'%' or profile->>'position' ilike '%'||$4||'%'))
        or profile->>'tags' ilike '%'||$4||'%')))
    order by case when not $2 and ${staffMember} then 0 else 1 end, name,id limit 50 offset $5`,
    [user.cohort, management, id, query.slice(0, 60), page * 50, status, selectedCohort, staffOnly],
  )
  return rows.map((r) => member(r, user, !!id, !management && r.id !== user.id && (!r.cohort || r.cohort !== user.cohort)))
}
export async function snapshot(db, user, path = '/app', compact = false) {
  authorized(user)
  const [, section, sub, detail] = path.split('/')
  const home = section === 'app' && !sub
  if (section === 'admin') admin(user)
  const management = section === 'admin'
  const kind = { notices: 'notice', events: 'event', classes: 'class', gallery: 'album' }[sub]
  const managementKind = { notices: 'notice', classes: 'class', albums: 'album', events: 'event' }[sub || 'notices']
  const managementPage = /^\d{1,6}$/.test(detail || '') ? Math.max(1,Number(detail)) : 1
  const kinds = home ? ['notice', 'event', 'class', 'album'] : management ? (managementKind ? [managementKind] : []) : kind ? [kind] : []
  const detailId = management && sub === 'events' ? path.split('/')[4] : !management && kind ? detail : null
  const postId = /^[a-f0-9-]{36}$/.test(detailId || '') ? detailId : null
  // Choose the four dashboard cards before loading attachments and counts.
  const eligible = `($3 or (${visibilitySQL})) and p.kind=any($4) and ($5::uuid is null or p.id=$5)`
  const localTime = "to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI:SS')"
  const startTime =
    "((p.payload->>'date') || ' ' || coalesce(p.payload->>'startsAt', p.payload->>'time') || ':00')"
  const feed = home
    ? `
    select distinct on (p.kind) p.id from posts p
    left join interactions own on own.post_id=p.id and own.member_id=$1
    where ${eligible} and case p.kind
      when 'class' then p.status<>'cancelled' and ${startTime}>=${localTime}
      when 'event' then p.status='published' and ${startTime}>=${localTime}
      else p.status='published' end
    order by p.kind,
      case when p.kind='notice' then case
        when p.payload->>'requiresAck'='true' and own.status is distinct from 'ack' then 0
        when own.status is null then 1 else 2 end end,
      case when p.kind in ('class','event') then ${startTime} end,
      p.created_at desc, p.id`
    : `select p.id from posts p where ${eligible} order by p.created_at desc, p.id limit ${management ? '51 offset $7' : '250'}`
  const posts = kinds.length ? (await db.query(
    `select p.id,p.kind,p.author,p.cohort,p.status,p.album_number, to_char(p.created_at at time zone 'Asia/Seoul','YYYY-MM-DD') as created_day,
    case when $6 then p.payload-'body'-'description' else p.payload end as payload,a.id as file_id,a.filename,a.bytes as file_size,case when p.kind='album' and m.preferences->>'directoryHidden'='true' then '비공개 회원' when p.kind='album' and m.status='withdrawn' then '탈퇴 회원' else m.name end as author_name,i.status as participation,
    (select count(*)::int from interactions where post_id=p.id and status='confirmed') as attendees,
    (select count(*)::int from photos where album=p.id and ready) as count
    ,case when $3 and p.kind='notice' and p.payload->>'requiresAck'='true' then (select count(*)::int from interactions where post_id=p.id and status='ack') end as acknowledged,
    case when $3 and p.kind='notice' and p.payload->>'requiresAck'='true' then (select count(*)::int from members t where t.status in ('active','alumni') and (p.cohort='' or t.cohort=p.cohort or t.role='super_admin') and (p.payload->>'target' is distinct from '관리자' or t.role='super_admin')) end as target_count
    from posts p join members m on m.id=p.author left join attachments a on a.post_id=p.id and a.ready left join interactions i on i.post_id=p.id and i.member_id=$1
    where p.id in (${feed}) order by p.created_at desc, p.id`,
    [user.id, user.cohort, user.role === 'super_admin', kinds, postId, home, ...(management ? [postId ? 0 : (managementPage-1)*50] : [])],
  )).rows : []
  const group = (kind) =>
    (management ? posts.slice(0,50) : posts)
      .filter((p) => p.kind === kind)
      .map((p) => ({
        ...p.payload,
        ...(p.payload.target === '현재 기수' && p.cohort ? { target: cohortLabel(p.cohort) } : {}),
        id: p.id,
        status: p.status,
        author: p.author_name,
        createdBy: p.author,
        acknowledgedCount: p.acknowledged,
        acknowledgementTargetCount: p.target_count,
        read: !!p.participation,
        acknowledged: p.participation === 'ack',
        attendees: p.attendees,
        participation: p.participation,
        cohort: cohortLabel(p.cohort) || '전체',
        attachment: p.kind === 'notice' ? p.filename : undefined,
        attachmentFileId: p.file_id,
        attachmentSizeBytes: p.file_size,
        attachmentMimeType: 'application/pdf',
        material:
          p.kind === 'class' && p.file_id
            ? { name: p.filename, type: /\.([a-z0-9]{1,10})$/i.exec(p.filename)?.[1].toUpperCase() || '파일', fileId: p.file_id, size: Math.ceil(p.file_size / 1000) + ' KB' }
            : undefined,
        count: p.count,
        ...(p.kind === 'album' ? { numberLabel: p.album_number, date: p.payload.date || p.created_day, cover: '' } : {}),
        host: p.payload.host || p.author_name,
      }))
  const inbox = sub === 'notifications'
  const summarizeInbox = compact && !inbox
  const unreadCount = (await db.query(
    'select count(*)::int as total from inbox where owner=$1 and not seen',
    [user.id],
  )).rows[0].total
  const notifications = summarizeInbox ? [] : (await db.query(
    'select id,kind as type,case when $2 then title else null end as title,case when $2 then body else null end as body,href,seen as read,created_at as "createdAt" from inbox where owner=$1 and ($2 or not seen) order by created_at desc limit 100',
    [user.id, inbox],
  )).rows
  const dataRequests = sub === 'settings' && detail === 'requests' ? (await db.query(
    `select id,kind as "requestType",description,status,created_at as "createdAt" from requests where owner=$1 order by created_at desc limit 50`,
    [user.id],
  )).rows : []
  const eventParticipationRequests = kind === 'event' && postId ? (await db.query(
    `select i.post_id as "eventId",i.member_id as "userId",i.status,attendee.name as "attendeeName",attendee.cohort as "attendeeCohort",i.updated_at as "requestedAt" from interactions i join posts p on p.id=i.post_id join members attendee on attendee.id=i.member_id where p.kind='event' and p.author=$1 and p.id=$2 order by i.updated_at desc limit 200`,
    [user.id, postId],
  )).rows : []
  const { rows: settings } = await db.query("select key,value from settings where key='serviceName'")
  const audits = management
    ? (
        await db.query(
          `select a.id,m.name as actor,a.action,a.target,a.created_at as "createdAt",'info' as level from audits a left join members m on m.id=a.actor order by a.created_at desc limit 50`,
        )
      ).rows
    : []
  return {
    ...(management ? { managementHasNext: posts.length>50 } : {}),
    ...(section === 'app' && sub === 'members' && !detail ? {
      directoryCohorts: (await db.query(
        `select distinct cohort from members where cohort<>'' and status in ('active','alumni') and consent is not null
          and preferences->>'directoryHidden' is distinct from 'true'`,
      )).rows.map(row => cohortLabel(row.cohort)),
    } : {}),
    ...(user.role === 'super_admin' && (management || ['class', 'event', 'album'].includes(kind)) ? {
      audienceCohorts: (await db.query(
        "select distinct cohort from members where cohort<>'' and status in ('active','alumni') union select distinct cohort from posts where cohort<>''",
      )).rows.map(row => cohortLabel(row.cohort)),
    } : {}),
    members: [member(user, user, true)],
    notices: group('notice'),
    classes: group('class'),
    events: group('event'),
    albums: group('album'),
    eventParticipationRequests: eventParticipationRequests.map(row => ({ ...row, attendeeCohort: cohortLabel(row.attendeeCohort) })),
    notifications,
    unreadCount,
    dataRequests,
    audits,
    settings: {
      serviceName: '원우수첩',
      ...Object.fromEntries(settings.map((s) => [s.key, s.value])),
      noticePush: user.preferences.noticePush ?? true,
      eventPush: user.preferences.eventPush ?? true,
      classPush: user.preferences.classPush ?? true,
    },
  }
}
export async function notify(
  db,
  kind,
  title,
  body,
  href,
  cohort = '',
  admins = false,
  owner = null,
  exclude = null,
) {
  const pref = { class: 'classPush', event: 'eventPush', notice: 'noticePush' }[kind]
  await db.query(
    `with inserted as (
    insert into inbox(owner,kind,title,body,href) select id,$1,$2,$3,$4 from members
    where status in ('active','alumni') and consent is not null and ($5='' or cohort=$5 or role='super_admin') and (not $6 or role='super_admin') and ($7::uuid is null or id=$7) and id is distinct from $9::uuid
    returning id,owner)
    insert into deliveries(notification,subscription)
    select i.id,s.id from inserted i join subscriptions s on s.owner=i.owner join members m on m.id=s.owner
    join sessions ss on ss.digest=s.session_digest and ss.expires_at>now()
    where coalesce((m.preferences->>$8)::boolean,true)`,
    [kind, title, body, href, cohort, admins, owner, pref || '', exclude],
  )
}
async function savePost(db, u, kind, b) {
  const p = b.item
  requireValue(p && typeof p === 'object')
  if (kind !== 'event') admin(u)
  requireValue(kind !== 'event' || !b.id)
  const data = { title: field(p, 'title', 160, true) }
  let status,
    cohort = u.cohort
  if (kind === 'notice') {
    Object.assign(data, {
      body: field(p, 'body', 12000, true),
      category: choice(p.category, ['긴급', '학사', '행사', '일반']),
      target: field(p, 'target', 32, true),
      publishedAt: new Date(p.publishedAt).toISOString(),
      isPinned: p.isPinned === true,
      requiresAck: p.requiresAck === true,
    })
    status = choice(p.status, ['draft', 'scheduled', 'published', 'archived'])
    if (data.target === '현재 기수') requireValue(cohort, 400, '내 정보에서 담당 기수를 설정해 주세요.')
    else if (['전체 원우', '관리자'].includes(data.target)) cohort = ''
    else {
      cohort = parseCohort(data.target)
      data.target = cohortLabel(cohort)
    }
  } else {
    data.description = field(p, 'description', 4000)
    if (kind === 'album') {
      status = choice(p.status, ['draft', 'published', 'archived'])
      cohort = p.cohort === '전체' ? '' : parseCohort(p.cohort)
    } else {
      data.date = field(p, 'date', 10, true)
      requireValue(/^\d{4}-\d{2}-\d{2}$/.test(data.date))
      requireValue(
        !Number.isNaN(Date.parse(data.date)) && new Date(data.date).toISOString().slice(0, 10) === data.date,
      )
      data.place = field(p, 'place', 200, true)
      if (kind === 'event') {
        data.category = choice(p.category, ['네트워킹', '세미나', '문화', '경조사'])
        data.time = field(p, 'time', 5, true)
        requireValue(/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time))
        data.target = field(p, 'target', 32) || '현재 기수'
        if (data.target === '현재 기수') requireValue(cohort, 400, '내 정보에서 담당 기수를 설정하거나 전체 원우를 선택해 주세요.')
        else if (data.target === '전체 원우') cohort = ''
        else {
          admin(u)
          cohort = parseCohort(data.target)
          data.target = cohortLabel(cohort)
        }
        data.externalUrl = field(p, 'externalUrl', 500)
        requireValue(!data.externalUrl || new URL(data.externalUrl).protocol === 'https:')
        data.capacity = p.capacity || null
        requireValue(
          !data.capacity || (Number.isInteger(data.capacity) && data.capacity > 0 && data.capacity <= 10000),
        )
        data.host = field(p, 'host', 100)
        status = 'published'
      } else {
        if (p.cohort !== undefined) cohort = p.cohort === '전체' ? '' : parseCohort(p.cohort)
        data.instructor = field(p, 'instructor', 100)
        data.startsAt = field(p, 'startsAt', 40, true)
        data.endsAt = field(p, 'endsAt', 40, true)
        requireValue(
          [data.startsAt, data.endsAt].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) &&
            data.endsAt > data.startsAt,
        )
        status = choice(p.status, ['scheduled', 'changed', 'cancelled'])
      }
    }
  }
  const {
    rows: [post],
  } = b.id
    ? await db.query(`update posts set payload=case when kind='album' and payload ? 'date'
        then $1::jsonb || jsonb_build_object('date',payload->'date') else $1::jsonb end,
        status=$2,cohort=$3 where id=$4 and kind=$5 returning id`, [
        data,
        status,
        cohort,
        b.id,
        kind,
      ])
    : await db.query(
        'insert into posts(kind,author,cohort,status,payload) values($1,$2,$3,$4,$5) returning id',
        [kind, u.id, cohort, status, data],
      )
  requireValue(post, 404)
  const paths = { notice: 'notices', class: 'classes', event: 'events' }
  if (paths[kind] && (kind === 'class' || status === 'published'))
    await notify(
      db,
      kind,
      data.title,
      '새 소식이 있습니다.',
      '/app/' + paths[kind] + '/' + post.id,
      cohort,
      data.target === '관리자',
      null,
      kind === 'event' ? u.id : null,
    )
  await db.query('insert into audits(actor,action,target) values ($1,$2,$3)', [u.id, kind + ' 저장', post.id])
  return { id: post.id }
}
export async function change(db, u, action, b) {
  authorized(u)
  const kinds = { saveNotice: 'notice', saveClass: 'class', saveAlbum: 'album', submitEvent: 'event' }
  if (Object.hasOwn(kinds, action)) return savePost(db, u, kinds[action], b)
  if (action === 'deleteContent') {
    admin(u)
    const kind = choice(b.kind,['notice','class','album'])
    requireValue(typeof b.id === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b.id))
    const {rows:[result]} = await db.query('select community.delete_content($1,$2,$3) as deleted',[u.digest,kind,b.id])
    requireValue(result.deleted,404,'삭제할 게시물을 찾을 수 없습니다.')
    return {}
  }
  if (action === 'grantAdmin') {
    admin(u)
    requireValue(typeof b.id === 'string' && b.id !== u.id)
    const { rows: [result] } = await db.query('select community.grant_member_admin($1,$2) as granted', [u.digest,b.id])
    requireValue(result.granted, 409, '현재 이 회원에게 권한을 부여할 수 없습니다.')
    await db.query("update members set profile=profile || jsonb_build_object('isStaff',true) where id=$1", [b.id])
  } else if (action === 'profile') {
    const identity = b.familyName !== undefined || b.givenName !== undefined ? parseNameParts(b) : null
    const cohort = b.cohort === undefined ? null : b.cohort === '' && u.profile.isStaff ? '' : parseCohort(b.cohort)
    const p = { ...identity?.parts }
    for (const [k, max] of Object.entries({ company: 120, position: 120, email: 254, phone: 40, bio: 1000 }))
      p[k] = field(b, k, max)
    requireValue(
      Array.isArray(b.tags) &&
        b.tags.length <= 10 &&
        b.tags.every((t) => typeof t === 'string' && t.length <= 30),
    )
    p.tags = b.tags
    if (['email','phone','bio'].some(key => p[key] !== (u.profile[key] ?? '')) ||
        JSON.stringify(p.tags) !== JSON.stringify(u.profile.tags ?? [])) recent(u)
    await db.query('update members set profile=profile || $1::jsonb, name=coalesce($3,name), cohort=coalesce($4,cohort) where id=$2', [p, u.id, identity?.name ?? null, cohort])
  } else if (action === 'privacy') {
    const p = {}
    for (const k of ['phone', 'email', 'company']) p[k] = choice(b[k], ['members','all_members','admins','hidden'])
    await db.query('update members set privacy=$1 where id=$2', [p, u.id])
  } else if (action === 'settings') {
    const prefs = {}
    for (const k of ['noticePush', 'eventPush', 'classPush'])
      if (k in b) {
        requireValue(typeof b[k] === 'boolean')
        prefs[k] = b[k]
      }
    const disabledKinds = ['notice', 'class', 'event'].filter((kind) => prefs[kind + 'Push'] === false)
    await db.query(
      `update members set preferences=preferences || $1::jsonb || coalesce(
      (select jsonb_object_agg(kind || 'PushDisabledAt', clock_timestamp()) from unnest($3::text[]) kind),
      '{}'::jsonb) where id=$2`,
      [prefs, u.id, disabledKinds],
    )
    if (disabledKinds.length)
      await db.query(
        `delete from deliveries d using inbox i
      where i.id=d.notification and i.owner=$1 and i.kind=any($2::text[])`,
        [u.id, disabledKinds],
      )
    if ('serviceName' in b) {
      admin(u)
      await db.query("insert into settings values('serviceName',$1) on conflict(key) do update set value=excluded.value", [field(b, 'serviceName', 254)])
    }
  } else if (action === 'request') {
    recent(u)
    await db.query('insert into requests(owner,kind,description) values ($1,$2,$3)', [
      u.id,
      choice(b.kind, ['access', 'correction', 'deletion', 'restriction', 'export']),
      field(b, 'description', 500, true),
    ])
  } else if (action === 'seen') {
    await db.query('update inbox set seen=true where owner=$1 and ($2::uuid is null or id=$2)', [
      u.id,
      b.id || null,
    ])
  } else if (action === 'memberStatus' || action === 'toggleSuspension') {
    admin(u)
    recent(u)
    const target = await db.query('select status from members where id=$1 for update', [b.id])
    const status =
      action === 'toggleSuspension'
        ? target.rows[0]?.status === 'suspended'
          ? 'active'
          : 'suspended'
        : choice(b.status, ['active', 'suspended', 'withdrawn'])
    const old =
      status === 'active'
        ? ['pending', 'suspended']
        : status === 'suspended'
          ? ['active', 'alumni']
          : ['pending', 'active', 'alumni', 'suspended']
    const result = await db.query(
      "update members set status=$1 where id=$2 and role='member' and status=any($3) returning id",
      [status, b.id, old],
    )
    requireValue(result.rowCount === 1, 409)
    await db.query('delete from sessions where member_id=$1', [b.id])
    await db.query('insert into audits(actor,action,target) values ($1,$2,$3)', [
      u.id,
      '회원 상태 ' + status,
      b.id,
    ])
  } else if (action === 'notify') {
    admin(u)
    recent(u)
    const target = choice(b.target, ['all', 'cohort', 'admins'])
    if (target === 'cohort') requireValue(u.cohort, 400, '내 정보에서 담당 기수를 설정해 주세요.')
    await notify(
      db,
      choice(b.type, ['notice', 'class', 'event', 'account', 'system']),
      field(b, 'title', 120, true),
      field(b, 'body', 400, true),
      '/app/notifications',
      target === 'cohort' ? u.cohort : '',
      target === 'admins',
    )
  } else if (['read', 'ack', 'join', 'participation', 'reviewEvent'].includes(action)) {
    const {
      rows: [p],
    } = await db.query(`select p.* from posts p where p.id=$1 and ($3 or (${visibilitySQL})) for update`, [
      b.id,
      u.cohort,
      u.role === 'super_admin',
    ])
    requireValue(p, 404)
    if (action === 'read' || action === 'ack') {
      requireValue(p.kind === 'notice')
      await db.query(
        `insert into interactions values ($1,$2,$3,now()) on conflict(post_id,member_id) do update set status=case when interactions.status='ack' then 'ack' else excluded.status end`,
        [p.id, u.id, action],
      )
    } else {
      requireValue(p.kind === 'event')
      if (action === 'reviewEvent') {
        admin(u)
        await db.query('update posts set status=$1 where id=$2', [b.approve ? 'published' : 'rejected', p.id])
      } else if (action === 'join') {
        requireValue(p.status === 'published')
        const {
          rows: [previous],
        } = await db.query('select status from interactions where post_id=$1 and member_id=$2', [p.id, u.id])
        const cancelled = ['pending_review', 'confirmed', 'waitlisted'].includes(previous?.status)
        await db.query(
          `insert into interactions values ($1,$2,$3,now()) on conflict(post_id,member_id)
           do update set status=excluded.status,updated_at=now()`,
          [p.id, u.id, cancelled ? 'cancelled' : 'pending_review'],
        )
        if (previous?.status === 'confirmed') {
          const {
            rows: [promoted],
          } = await db.query(
            `update interactions set status='confirmed',updated_at=now()
            where post_id=$1 and member_id=(select i.member_id from interactions i join members m on m.id=i.member_id
            where i.post_id=$1 and i.status='waitlisted' and m.status in ('active','alumni')
            order by i.updated_at,i.member_id limit 1) returning member_id`,
            [p.id],
          )
          if (promoted) {
            await notify(
              db,
              'event',
              p.payload.title,
              '대기 중이던 행사 참석이 확정되었습니다.',
              '/app/events/' + p.id,
              p.cohort,
              false,
              promoted.member_id,
            )
            await db.query("insert into audits(actor,action,target) values ($1,'행사 대기자 승급',$2)", [
              u.id,
              p.id,
            ])
          }
        }
        await db.query('insert into audits(actor,action,target) values ($1,$2,$3)', [
          u.id,
          cancelled ? '행사 참석 취소' : '행사 참석 신청',
          p.id,
        ])
      } else {
        requireValue(p.author === u.id, 403)
        requireValue(p.status === 'published', 409)
        const {
          rows: [count],
        } = await db.query(
          "select count(*)::int as n from interactions where post_id=$1 and status='confirmed'",
          [p.id],
        )
        const status = !b.approve
          ? 'rejected'
          : p.payload.capacity && count.n >= p.payload.capacity
            ? 'waitlisted'
            : 'confirmed'
        requireValue(
          (
            await db.query(
              "update interactions set status=$1 where post_id=$2 and member_id=$3 and status='pending_review'",
              [status, p.id, b.userId],
            )
          ).rowCount,
          409,
        )
        await db.query('insert into audits(actor,action,target) values ($1,$2,$3)', [
          u.id,
          '행사 참석 ' + status,
          p.id,
        ])
      }
    }
  } else requireValue(false, 404)
  return {}
}
