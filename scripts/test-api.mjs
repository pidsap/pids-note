import assert from 'node:assert/strict'
import sharp from 'sharp'
import { writePrivate, removePrivate } from '../server/storage.mjs'
import { database, transaction, token, digest } from '../server/db.mjs'

const origin = process.env.APP_ORIGIN
assert.equal(new URL(origin).hostname, '127.0.0.1')
assert.match(
  new URL(process.env.DATABASE_URL).searchParams.get('host') || '',
  /^\/tmp\/mba-neon-pg\.[A-Za-z0-9]+$/,
)
const created = []
const testObjects = []
const cohort = 'AMP 999기'
async function fixture(status = 'active', role = 'member', group = cohort) {
  const cookie = token()
  const id = await transaction(async (db) => {
    const {
      rows: [m],
    } = await db.query(
      `insert into members(kakao_subject,name,cohort,role,status,consent,profile) values ($1,'시험원우',$2,$3,$4,$5,$6) returning id`,
      [
        'test-' + token(),
        group,
        role,
        status,
        status === 'active' ? { version: 1 } : null,
        { phone: '010-0000-0000', email: 'private@example.invalid' },
      ],
    )
    await db.query("insert into sessions(digest,member_id,expires_at) values ($1,$2,now()+interval '1 hour')", [
      digest(cookie),
      m.id,
    ])
    return m.id
  })
  created.push(id)
  return { id, cookie }
}
async function request(path, u, body, status = 200, requestOrigin = origin) {
  const res = await fetch(origin + '/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Origin: requestOrigin,
      Cookie: u ? 'session=' + u.cookie : '',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  assert.equal(res.status, status, path + ' expected ' + status + ' received ' + res.status)
  return res.headers.get('content-type')?.includes('json') ? res.json() : Buffer.from(await res.arrayBuffer())
}
try {
  const owner = await fixture('active', 'super_admin')
  await request('withdrawSelf',owner,{confirmed:true},409)
  const departing=await fixture()
  const otherSession=token()
  await transaction(db=>db.query("insert into sessions(digest,member_id,expires_at) values($1,$2,now()+interval '1 hour')",[digest(otherSession),departing.id]))
  await request('withdrawSelf',departing,{confirmed:false},400)
  await request('withdrawSelf',departing,{confirmed:true,id:owner.id},400)
  await request('withdrawSelf',departing,{confirmed:true})
  await request('state',departing,undefined,401)
  await request('state',{cookie:otherSession},undefined,401)
  assert.deepEqual(await request('members?id='+departing.id,owner),[])
  const peer = await fixture()
  const stranger = await fixture('active', 'member', 'AMP 998기')
  const applicant = await fixture('new')
  const staff = await fixture('new')
  await request('staff-link',peer,{},403)
  const invited = (await request('staff-link',owner,{})).url.split('#')[1]
  await request('register-staff',staff,{familyName:'교',givenName:'직원검수',company:'검수기관',position:'교수',agreed:true},403)
  staff.cookie += '; staffInvite=' + invited
  await request('register-staff',null,{familyName:'교',givenName:'직원검수',agreed:true},401)
  await request('register',staff,{name:'교직원검수',agreed:true},400)
  await request('register-staff',staff,{familyName:'교',givenName:'직원검수',company:'검수기관',position:'교수',agreed:true})
  await request('register-staff',staff,{familyName:'교',givenName:'직원검수',company:'검수기관',position:'교수',agreed:true})
  assert.deepEqual(await request('members?q=교직원검수',peer),[])
  assert.deepEqual(await request('members?management=1&id='+staff.id,owner),[])
  assert.equal((await transaction(db=>db.query('select status from members where id=$1',[staff.id]))).rows[0].status,'registering')
  await request('onboard',staff,{required:true,contactSharing:false,marketing:false})
  const detail=(await request('members?id='+staff.id,peer))[0]
  assert.equal(detail.isStaff,true)
  assert.equal(detail.role,'super_admin')
  assert.equal(detail.cohort,'')
  assert.equal((await request('members', stranger))[0].id,staff.id)
  await request('profile',staff,{company:'비공개검수소속',position:'담당자',phone:'010-0010-0010',email:'qa@example.test',bio:'내 소개',tags:['내부관심사']})
  await request('privacy',staff,{phone:'members',email:'members',company:'members'})
  const outside=(await request('members?id='+staff.id,stranger))[0]
  assert.equal(outside.name,'교직원검수')
  assert.ok(outside.isStaff)
  for (const key of ['company','position','phone','email','bio']) assert.equal(outside[key],'')
  assert.deepEqual(outside.tags,[])
  assert.deepEqual(await request('members?q=내부관심사',stranger),[])
  assert.ok((await request('members?q=교직원',stranger)).some(row=>row.id===staff.id))
  assert.equal((await request('members?id='+staff.id,peer))[0].phone,'')
  await request('privacy',staff,{phone:'hidden',email:'hidden',company:'all_members'})
  assert.equal((await request('members?id='+staff.id,stranger))[0].position,'담당자')
  assert.equal((await request('members?q=비공개검수소속',stranger))[0].id,staff.id)
  await request('privacy',staff,{phone:'members',email:'hidden',company:'hidden'})
  assert.deepEqual(await request('members?q=비공개검수소속',stranger),[])
  const profile=(await request('view?path=/app/settings/profile',staff)).state.members[0]
  await request('profile',staff,{...profile,cohort})
  assert.equal((await request('members?id='+staff.id,peer))[0].phone,'010-0010-0010')
  await request('grantAdmin',staff,{id:staff.id},400)
  const elevated=await fixture()
  await request('grantAdmin',owner,{id:elevated.id})
  await request('grantAdmin',owner,{id:elevated.id})
  assert.equal((await request('account',elevated)).session.role,'super_admin')
  const grantAudit=await transaction(db=>db.query("select count(*)::int as count from audits where action='관리자 권한 부여' and target=$1",[elevated.id]))
  assert.equal(grantAudit.rows[0].count,1)
  console.log('PASS verified staff signup with administrative access, authorized promotion and single audit record')
  assert.deepEqual(await request('view?path=/app', null), { account: { session: null, stage: 'login' }, state: null })
  assert.equal((await request('view?path=/admin', owner)).account.stage, 'ready')
  const compact = await request('view?path=/app/members', peer)
  assert.equal(compact.account.stage, 'ready')
  assert.equal(compact.state.members[0].id, peer.id)
  assert.deepEqual(compact.state.notifications, [])
  assert.equal(compact.state.unreadCount, 0)
  for (const [user, destination] of [[null, '/auth/login'], [peer, '/app']]) {
    const r = await fetch(origin + '/api/admin-entry', {
      headers: user ? {Cookie: 'session=' + user.cookie} : {}, redirect: 'manual',
    })
    assert.equal(r.status, 302)
    assert.equal(r.headers.get('location'), destination)
  }
  assert.equal((await request('view?path=/admin', peer)).state, null)
  await request('state?view=/admin', peer, undefined, 403)
  await request('state', null, undefined, 401)
  await request('state', owner)
  await request('enroll', owner, {}, 404)
  await request('verify', owner, { code: '123456' }, 404)
  await request('register', applicant, { name: '테스트원우', cohort, agreed: true },400)
  await request('register', applicant, { name:'테스트원우',cohort,company:'검수기관',position:'검수원',agreed:true })
  await request('state', applicant, undefined, 403)
  await request('memberStatus', peer, { id: applicant.id, status: 'active' }, 403)
  assert.equal((await request('account', applicant)).stage, 'onboarding')
  await request('memberStatus', owner, { id: applicant.id, status: 'active' }, 409)
  const choices = {required:true,contactSharing:false,marketing:false}
  await request('onboard', applicant, {...choices, required:false}, 400)
  assert.equal((await request('account', applicant)).stage, 'onboarding')
  await Promise.all([request('onboard', applicant, choices), request('onboard', applicant, choices)])
  const readConsent = async () => (await transaction(db => db.query(
    'select consent,privacy from members where id=$1', [applicant.id],
  ))).rows[0]
  const saved = await readConsent()
  assert.equal(saved.consent.contactSharing, false)
  assert.equal(saved.privacy.email, 'hidden')
  await request('onboard', applicant, {...choices,contactSharing:true,marketing:true})
  assert.deepEqual(await readConsent(), saved)
  assert.equal((await request('account', applicant)).stage, 'ready')
  await request('state', applicant)
  await request('profile', applicant, {}, 403, 'https://another.example')
  assert.deepEqual(
    (await request('state', peer)).members.map((m) => m.id),
    [peer.id],
  )
  for (const [viewer,target] of [[peer,stranger],[stranger,peer]]) {
    const [profile] = await request('members?id='+target.id,viewer)
    assert.equal(profile.id,target.id)
    for (const field of ['phone','email','company','position','bio']) assert.equal(profile[field],'')
    assert.deepEqual(profile.tags,[])
  }
  await request('privacy',peer,{phone:'all_members',email:'hidden',company:'all_members'})
  const shared=(await request('members?id='+peer.id,stranger))[0]
  assert.equal(shared.phone,'010-0000-0000')
  assert.equal(shared.email,'')
  assert.ok((await request('members?q='+encodeURIComponent(shared.company),stranger)).some(m=>m.id===peer.id))
  await request('privacy',peer,{phone:'hidden',email:'hidden',company:'hidden'})
  assert.equal((await request('members?id=' + peer.id, applicant))[0].phone, '')
  await request('privacy', peer, { phone: 'members', email: 'hidden', company: 'hidden' })
  assert.equal((await request('members?id=' + peer.id, applicant))[0].phone, '010-0000-0000')
  assert.equal((await request('members', applicant)).find((m) => m.id === peer.id).phone, '')
  const { id: album } = await request('saveAlbum', owner, {
    item: { title: '검수 앨범', description: '', cohort, status: 'published' },
  })
  const readAlbum = async () => (await request('state?view=/app/gallery',peer)).albums.find(a => a.id === album)
  const firstAlbum = await readAlbum()
  assert.match(firstAlbum.numberLabel,/^[1-9]\d*$/)
  await request('saveAlbum',owner,{id:album,item:{title:'검수 앨범',description:'수정',cohort,status:'published'}})
  assert.equal((await readAlbum()).numberLabel,firstAlbum.numberLabel)
  const image = (
    await sharp({ create: { width: 1600, height: 1200, channels: 3, background: 'red' } })
      .webp()
      .toBuffer()
  ).toString('base64')
  const hidden = await fixture()
  await transaction(db => db.query("update members set preferences=preferences || jsonb_build_object('directoryHidden',true) where id=$1", [hidden.id]))
  assert.deepEqual(await request('members?id=' + hidden.id, peer), [])
  assert.ok(!(await request('members?q=시험원우', peer)).some(row => row.id === hidden.id))
  for (const viewer of [hidden,owner]) assert.deepEqual(await request('members?id=' + hidden.id, viewer), [])
  assert.ok((await request('members?management=1', owner)).some(row => row.id === hidden.id))
  const editable = await fixture()
  await transaction(db => db.query("update sessions set verified_at=now()-interval '1 day' where member_id=$1", [editable.id]))
  const oldProfile=(await request('view?path=/app/settings/profile',editable)).state.members[0]
  const edits={...oldProfile, familyName:'남궁', givenName:'정은', cohort:'최고위과정 998기'}
  await request('profile',editable,edits)
  assert.equal((await request('members?id='+editable.id,peer))[0].name,'남궁정은')
  const changed=(await request('members?id='+editable.id,stranger))[0]
  assert.equal(changed.name,'남궁정은')
  assert.equal(changed.initials,'정은')
  assert.equal(changed.cohort,'최고위과정 998기')
  await request('profile',editable,{...edits,givenName:'  '},400)
  await request('profile',editable,{...edits,cohort:'최고위과정 0기'},400)
  await request('profile',editable,{...edits,phone:'010-1111-1111'},403)
  const { id: portrait } = await request('upload', hidden, { image })
  await request('photo/' + portrait, peer, undefined, 404)
  await request('photo/' + portrait + '?size=preview', peer, undefined, 404)
  await request('photo/' + portrait, hidden)
  await request('upload', stranger, { album, image }, 404)
  const memberPhoto=await request('upload', peer, { album, image })
  assert.ok((await request('photo/'+memberPhoto.id,applicant)).length>0)
  await transaction(db=>db.query("update members set preferences=preferences||'{\"directoryHidden\":true}' where id=$1",[peer.id]))
  assert.equal((await request('album?id='+album,staff)).find(p=>p.id===memberPhoto.id)?.authorName,'비공개 회원')
  await transaction(db=>db.query("update members set preferences=preferences-'directoryHidden' where id=$1",[peer.id]))
  await request('deletePhoto',peer,{id:memberPhoto.id})
  await transaction(db=>db.query('delete from photos where id=$1 and not ready',[memberPhoto.id]))
  assert.equal((await request('members?id='+stranger.id,staff))[0].id,stranger.id)
  const schedule=await request('saveClass',staff,{item:{title:'기수 수업',date:'2030-01-05',startsAt:'09:00',endsAt:'10:00',place:'강의실',cohort:'최고위과정 998기',status:'scheduled'}})
  assert.ok((await request('state?view=/app/classes',stranger)).classes.some(row=>row.id===schedule.id))
  assert.ok((await request('state?view=/app/notifications',staff)).notifications.some(row=>row.href.endsWith(schedule.id)))
  assert.ok(!(await request('state?view=/app/notifications',peer)).notifications.some(row=>row.href.endsWith(schedule.id)))
  const audience = '최고위과정 998기'
  const staffView = await request('state?view=/app/classes', staff)
  assert.ok(staffView.audienceCohorts.includes(audience))
  const directoryView = await request('state?view=/app/members', staff)
  assert.ok(directoryView.directoryCohorts.includes(audience))
  const scopedMembers = await request('members?cohort='+encodeURIComponent(audience),staff)
  assert.ok(scopedMembers.some(member => member.id === stranger.id))
  assert.ok(scopedMembers.every(member => member.cohort === audience || member.isStaff))
  for (const reader of [peer, stranger]) {
    for (const filter of ['', audience, 'staff']) {
      const params = new URLSearchParams({cohort:filter})
      const rows = await request('members?'+params,reader)
      assert.ok(rows.some(row=>row.id===staff.id && row.isStaff))
      assert.ok(rows.some(row=>row.id===owner.id && row.isStaff))
      assert.ok(!rows.some(row=>row.id===hidden.id))
      if (filter==='staff') assert.ok(rows.every(row=>row.isStaff))
    }
  }
  assert.ok((await request('members?cohort='+encodeURIComponent(audience),peer)).some(member => member.id === stranger.id))
  assert.ok((await request('state?view=/app/members',peer)).directoryCohorts.includes(audience))

  assert.equal((await request('state?view=/app/classes', peer)).audienceCohorts, undefined)
  for (const [action, section, fields] of [
    ['saveNotice', 'notices', { body: '안내', category: '일반', status: 'published', publishedAt: new Date().toISOString() }],
    ['submitEvent', 'events', { date: '2030-01-05', time: '12:00', category: '문화', place: '강의실' }],
  ]) {
    const item = { title: '선택한 기수만 공개', target: audience, ...fields }
    const post = await request(action, staff, { item })
    const path = 'state?view=/app/' + section + '/' + post.id
    assert.equal((await request(path, stranger))[section][0].target, audience)
    assert.deepEqual((await request(path, peer))[section], [])
    if (action === 'submitEvent') await request(action, peer, { item }, 403)
  }
  await request('class-calendar?month=2026-13',staff,undefined,400)
  await request('class-calendar?month=2026-12',null,undefined,401)
  const calendarMonth='2079-11'
  const older=(await transaction(db=>db.query(
    "insert into posts(kind,author,cohort,status,payload,created_at) values('class',$1,$2,'scheduled',$3,now()-interval '2 years') returning id",
    [staff.id,'AMP 998기',{date:calendarMonth+'-12',title:'보존 수업',startsAt:'18:00',endsAt:'19:00',place:'강의실'}]))).rows[0]
  await transaction(db=>db.query("insert into posts(kind,author,cohort,status,payload) select 'class',$1,$2,'scheduled',$3 from generate_series(1,251)",
    [staff.id,'AMP 998기',{date:'2080-11-14',title:'다른 달',startsAt:'10:00',endsAt:'11:00'}]))
  const calendar='class-calendar?month='+calendarMonth
  assert.deepEqual((await request(calendar,stranger)).map(c=>c.id),[older.id])
  assert.deepEqual(await request(calendar,peer),[])
  assert.ok((await request(calendar,staff)).some(c=>c.id===older.id))
  console.log('PASS monthly calendar beyond the 250-item feed, month validation and cohort access')
  const pdfItem = {title:'첨부 수업',date:'2030-01-05',startsAt:'13:00',endsAt:'14:00',place:'강의실',cohort:audience,status:'scheduled'}
  const upload = (contents, name='자료.pdf') => ({item:pdfItem, material:{name,base64:Buffer.from(contents).toString('base64')}})
  const pdfContent = '%PDF-1.4\nclass\n%%EOF'
  await request('saveClassWithFile',peer,upload(pdfContent),403)
  await request('saveClassWithFile',staff,upload('wrong file'),400)
  await request('saveClassWithFile',staff,upload(Buffer.alloc(3000001)),413)
  const attached = await request('saveClassWithFile',staff,upload(pdfContent))
  const classPath = 'state?view=/app/classes/'+attached.id
  const fileId = (await request(classPath,stranger)).classes[0].material.fileId
  assert.deepEqual(await request('attachment/'+fileId,stranger), Buffer.from(pdfContent))
  await request('attachment/'+fileId,peer,undefined,404)
  await request('saveClassWithFile',staff,{id:attached.id,...upload('invalid data')},400)
  assert.equal((await request(classPath,stranger)).classes[0].material.fileId,fileId)
  await request('saveClassWithFile',staff,{id:attached.id,...upload(pdfContent+'\n','수정.pdf')})
  const updatedMaterial = (await request(classPath,stranger)).classes[0].material
  assert.equal(updatedMaterial.name,'수정.pdf')
  assert.notEqual(updatedMaterial.fileId,fileId)
  await request('attachment/'+fileId,stranger,undefined,404)
  testObjects.push('community/attachments/'+fileId+'.pdf', 'community/attachments/'+updatedMaterial.fileId+'.pdf')
  console.log('PASS class PDF create, replace, file validation, cohort access and retirement')
  await request('beginClassFile',peer,{size:1},403)
  await request('beginClassFile',staff,{size:10000001},413)
  const {uploadId} = await request('beginClassFile',staff,{size:1})
  const finish = {uploadId,item:pdfItem,id:attached.id,name:'첨부자료'}
  const part = {uploadId,part:0,base64:'YQ=='}
  await request('classFilePart',owner,part,404)
  await request('finishClassFile',staff,finish,409)
  await request('classFilePart',staff,part)
  await request('classFilePart',staff,part)
  await request('classFilePart',staff,{...part,base64:'Yg=='},409)
  await request('finishClassFile',staff,finish)
  assert.equal((await request('finishClassFile',staff,finish)).id,attached.id)
  assert.equal((await request(classPath,stranger)).classes[0].material.type,'파일')
  assert.deepEqual(await request('attachment/'+uploadId,stranger),Buffer.from('a'))
  await request('attachment/'+uploadId,peer,undefined,404)
  testObjects.push('community/attachments/'+uploadId+'.pdf')
  console.log('PASS arbitrary class files, partial upload, ownership, duplicate delivery and protected download')
  const returning = await fixture('active','member','AMP 92기')
  await request('accept-staff-invite',returning,{confirmed:true},403)
  const withInvite = {...returning,cookie:returning.cookie+'; staffInvite='+invited}
  await request('accept-staff-invite',withInvite,{confirmed:false},400)
  await request('accept-staff-invite',withInvite,{confirmed:true,id:peer.id},400)
  await Promise.all([request('accept-staff-invite',withInvite,{confirmed:true}), request('accept-staff-invite',withInvite,{confirmed:true})])
  await request('accept-staff-invite',returning,{confirmed:true})
  const restored=(await request('members?id='+returning.id,stranger))[0]
  assert.equal(restored.isStaff,true)
  assert.equal(restored.cohort,'최고위과정 92기')
  assert.equal((await request('account',returning)).session.role,'super_admin')
  assert.equal((await transaction(db=>db.query("select 1 from audits where actor=$1 and action='교직원 초대 수락'",[returning.id]))).rowCount,1)
  console.log('PASS consenting member accepts staff link once and appears as staff across cohorts')
  const jpeg = (await sharp(Buffer.from(image,'base64')).jpeg().toBuffer()).toString('base64')
  let visiblePortrait
  for (let i=0;i<3;i++) visiblePortrait=await request('upload', peer, {image:jpeg})
  const otherPortrait=(await request('members?id='+peer.id,stranger))[0].avatarUrl
  assert.equal(otherPortrait,'/api/photo/'+visiblePortrait.id)
  assert.equal((await request('members',stranger)).find(m=>m.id===peer.id).avatarUrl,otherPortrait)
  const returnedImage=await request('photo/'+visiblePortrait.id,stranger)
  assert.equal((await sharp(returnedImage).metadata()).format,'webp')
  await request('photo/'+visiblePortrait.id,null,undefined,401)
  await request('photo/'+portrait,stranger,undefined,404)
  const { id: photo } = await request('upload', staff, { album, image })
  assert.ok((await sharp(await request('photo/' + photo, applicant)).metadata()).width <= 1440)
  assert.ok((await sharp(await request('photo/' + photo + '?size=preview', applicant)).metadata()).width <= 320)
  assert.deepEqual(await request('photo/'+photo+'?download=1&size=preview',applicant), await request('photo/'+photo,applicant))
  await request('photo/'+photo+'?download=1',stranger,undefined,404)
  await request('photo/'+photo+'?download=1',null,undefined,401)
  await request('photo/' + photo, stranger, undefined, 404)
  await request('photo/' + photo, null, undefined, 401)
  await request('upload', staff, { album, image: 'a'.repeat(660001) }, 413)
  await request('upload', staff, { album, image: Buffer.from('RIFF0000WEBPbad').toString('base64') }, 400)
  const entries=await request('album?id='+album,staff)
  assert.equal(entries.find(p=>p.id===photo).canDelete,true)
  assert.equal(entries.find(p=>p.id===photo).authorName,(await request('members?id='+staff.id,staff))[0].name)
  await request('deletePhoto', stranger, { id: photo }, 404)
  const ownBatchPhoto = await request('upload', applicant, {album, image})
  const batch = {album, ids:[ownBatchPhoto.id, photo]}
  await request('deleteAlbumPhotos', applicant, batch, 404)
  assert.equal((await request('album?id='+album, staff)).filter(p => batch.ids.includes(p.id)).length, 2)
  await request('deleteAlbumPhotos', staff, {album, ids:[photo, visiblePortrait.id]}, 404)
  await request('deleteAlbumPhotos', staff, {album, ids:[]}, 400)
  await request('deleteAlbumPhotos', staff, batch)
  await request('deleteAlbumPhotos', staff, batch)
  await request('photo/' + photo, applicant, undefined, 404)
  await transaction((db) =>
    db.query('insert into photos(owner,album,bytes) select $1,$2,1 from generate_series(1,38)', [
      staff.id,
      album,
    ]),
  )
  const racing = await Promise.all(
    [0, 1].map(() =>
      fetch(origin + '/api/upload', {
        method: 'POST',
        headers: { origin, cookie: 'session=' + staff.cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ album, image }),
      }),
    ),
  )
  assert.deepEqual(racing.map((r) => r.status).sort(), [200, 409])
  await transaction((db) =>
    db.query('insert into photos(owner,album,bytes) select $1,$2,1 from generate_series(1,40)', [
      owner.id,
      album,
    ]),
  )
  await request('upload', elevated, { album, image }, 409)
  const {
    rows: [secondAlbum],
  } = await transaction((db) =>
    db.query(
      "insert into posts(kind,author,cohort,status,payload) values('album',$1,$2,'published','{}') returning id",
      [owner.id, cohort],
    ),
  )
  await transaction((db) =>
    db.query('insert into photos(owner,album,bytes) select $1,$2,300000 from generate_series(1,1667)', [
      owner.id,
      secondAlbum.id,
    ]),
  )
  await request('upload', applicant, { image }, 409)
  await transaction(db=>db.query('delete from photos where album=$1',[secondAlbum.id]))
  const { id: event } = await request('submitEvent', peer, {
    item: {
      title: '검수 행사',
      date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      time: '12:30',
      category: '문화',
      target: '현재 기수',
      place: '강의실',
      capacity: 1,
    },
  })
  const secondApplicant = await fixture()
  const candidates = [applicant, secondApplicant]
  await Promise.all(candidates.map((candidate) => request('join', candidate, { id: event })))
  await Promise.all(
    candidates.map((candidate) =>
      request('participation', peer, { id: event, userId: candidate.id, approve: true }),
    ),
  )
  const states = await Promise.all(
    candidates.map(
      async (candidate) =>
        (await request('state?view=/app/events/' + event, candidate)).events[0].participation,
    ),
  )
  assert.deepEqual([...states].sort(), ['confirmed', 'waitlisted'])
  const waiting = candidates[states.indexOf('waitlisted')]
  await request('join', candidates[states.indexOf('confirmed')], { id: event })
  assert.equal((await request('state?view=/app/events/' + event, waiting)).events[0].participation, 'confirmed')
  const inbox = (await request('view?path=/app/notifications', waiting)).state.notifications
  assert.ok(inbox.some(n => n.body.includes('확정')))
  const home = (await request('view?path=/app', waiting)).state
  assert.deepEqual(home.notifications, [])
  assert.equal(home.unreadCount, inbox.filter(n => !n.read).length)
  assert.ok(
    !(await request('state?view=/app/notifications', peer)).notifications.some((n) => n.href.endsWith(event)),
  )
  await transaction((db) =>
    db.query(`update posts set payload=jsonb_set(payload,'{date}','"2000-01-01"') where id=$1`, [event]),
  )
  const cron = await fetch(origin + '/api/jobs/push', {
    headers: { Authorization: 'Bearer ' + process.env.CRON_SECRET },
  })
  assert.equal(cron.status, 200)
  assert.equal((await request('state?view=/app/events/' + event, peer)).events[0].status, 'archived')
  await request('join', applicant, { id: event }, 400)
  await request('request', peer, { kind: 'access', description: '처리 상태 확인' })
  await transaction((db) => db.query("update requests set status='completed' where owner=$1", [peer.id]))
  assert.equal((await request('state?view=/app/settings/requests', peer)).dataRequests[0].status, 'completed')
  assert.ok(!(await request('state?view=/app/settings/requests', waiting)).dataRequests.length)
  console.log('PASS event audience, waitlist promotion, automatic archive and private request status')
  const { id: notice } = await request('saveNotice', owner, {
    item: {
      title: '기수 공지',
      body: '검수',
      category: '일반',
      status: 'published',
      target: '현재 기수',
      publishedAt: new Date().toISOString(),
    },
  })
  const pdf = Buffer.from('%PDF-1.4\n%%EOF')
  const {
    rows: [attachment],
  } = await transaction((db) =>
    db.query(
      "insert into attachments(post_id,filename,bytes,ready) values($1,'class.pdf',$2,true) returning id",
      [notice, pdf.length],
    ),
  )
  const pdfPath = 'community/attachments/' + attachment.id + '.pdf'
  await writePrivate(pdfPath, pdf, 'application/pdf')
  testObjects.push(pdfPath)
  assert.deepEqual(await request('attachment/' + attachment.id, peer), pdf)
  await request('attachment/' + attachment.id, stranger, undefined, 404)
  await transaction((db) =>
    db.query('update download_usage set bytes=30000000 where scope=$1 and day=current_date', [peer.id]),
  )
  await request('attachment/' + attachment.id, peer, undefined, 429)
  await request('ack', peer, { id: notice })
  assert.equal(
    (await request('state?view=/app/notices', peer)).notices.find((n) => n.id === notice).acknowledged,
    true,
  )
  assert.ok(!(await request('state', stranger)).notices.some((n) => n.id === notice))
  await request('jobs/push', null, undefined, 401)
  await request('subscribe', peer, { endpoint: 'http://127.0.0.1/private' }, 400)
  await request('memberStatus', owner, { id: applicant.id, status: 'suspended' })
  await request('photo/' + photo, applicant, undefined, 401)
  assert.deepEqual((await request('members?management=1&status=suspended', owner)).map(m => m.id), [applicant.id])
  await request('members?management=1&status=suspended', peer, undefined, 403)
  const previous = await fixture('pending')
  assert.equal((await request('account', previous)).stage, 'onboarding')
  await request('register', previous, {name: '재가입', cohort, agreed: true}, 400)
  await request('memberStatus', owner, {id: applicant.id, status: 'active'})
  await request('memberStatus', owner, {id: applicant.id, status: 'withdrawn'})
  await request('state', applicant, undefined, 401)
  const { rows: roster } = await transaction((db) =>
    db.query(
      `insert into members(kakao_subject,name,cohort,status,consent)
    select $1||i::text,'가상원우'||i::text,$2,'active','{}' from generate_series(1,1000) i returning id`,
      ['roster-' + token(), cohort],
    ),
  )
  created.push(...roster.map((m) => m.id))
  assert.equal((await request('state', peer)).members.length, 1)
  await transaction((db) =>
    db.query(
      `insert into posts(kind,author,cohort,status,payload)
    select 'album',$1,$2,'published',jsonb_build_object('date','2024-01-01','title','지난 사진첩') from generate_series(1,270)`,
      [owner.id, cohort],
    ),
  )
  const dashboard = await request('state', peer)
  assert.equal(dashboard.albums.length, 1)
  const firstPage=await request('state?view=/admin/albums/1',owner)
  const secondPage=await request('state?view=/admin/albums/2',owner)
  assert.equal(firstPage.albums.length,50);assert.equal(firstPage.managementHasNext,true)
  assert.equal(secondPage.albums.length,50)
  assert.ok(!secondPage.albums.some(a=>firstPage.albums.some(b=>a.id===b.id)))
  const deleteAlbum=await request('saveAlbum',owner,{item:{title:'삭제 검수',cohort:'전체',status:'published'}})
  const newPhoto=await request('upload',elevated,{image,album:deleteAlbum.id})
  for (const ext of ['.webp','.thumb.webp']) testObjects.push('community/photos/'+newPhoto.id+ext)
  await request('deleteContent',peer,{kind:'album',id:deleteAlbum.id},403)
  await request('deleteContent',owner,{kind:'notice',id:deleteAlbum.id},404)
  assert.equal((await request('album?id='+deleteAlbum.id,owner)).length,1)
  await request('deleteContent',owner,{kind:'album',id:deleteAlbum.id})
  await request('photo/'+newPhoto.id,owner,undefined,404)
  assert.equal((await transaction(db=>db.query('select 1 from photos where id=$1 and not ready and album is null',[newPhoto.id]))).rowCount,1)
  await request('deleteContent',owner,{kind:'album',id:deleteAlbum.id},404)
  for(const kind of ['notice','class']){
    const {rows:[post]}=await transaction(db=>db.query("insert into posts(author,kind,cohort,status,payload) values($1,$2,'','published','{}') returning id",[owner.id,kind]))
    const {rows:[file]}=await transaction(db=>db.query("insert into attachments(post_id,filename,bytes,ready) values($1,'qa.pdf',1,true) returning id",[post.id]))
    const href='/app/'+(kind==='notice'?'notices':'classes')+'/'+post.id
    await transaction(db=>db.query("insert into inbox(owner,kind,title,body,href) values($1,$2,'qa','qa',$3)",[peer.id,kind,href]))
    await request('deleteContent',owner,{kind,id:post.id})
    await request('attachment/'+file.id,owner,undefined,404)
    assert.equal((await transaction(db=>db.query('select 1 from pending_class_files where id=$1 and bytes=0',[file.id]))).rowCount,1)
    assert.equal((await transaction(db=>db.query('select 1 from inbox where href=$1',[href]))).rowCount,0)
  }
  console.log('PASS paged staff content management, restricted deletion, private photo/file retirement and related inbox cleanup')
  assert.equal(dashboard.albums[0].title,'지난 사진첩')
  assert.notEqual(dashboard.albums[0].numberLabel,firstAlbum.numberLabel)
  assert.deepEqual(
    dashboard.notices.map((n) => n.id),
    [notice],
  )
  assert.equal(dashboard.notices[0].body, undefined)
  console.log('PASS dashboard card selection with 270 newer records in one category')
  const readers = roster.slice(0, 50).map(({ id }) => ({ id, cookie: token() }))
  await transaction((db) =>
    db.query(
      `insert into sessions(digest,member_id,expires_at)
    select d,m,now()+interval '1 hour' from unnest($1::text[],$2::uuid[]) as t(d,m)`,
      [readers.map((r) => digest(r.cookie)), readers.map((r) => r.id)],
    ),
  )
  const durations = await Promise.all(
    readers.map(async (reader) => {
      const start = performance.now()
      assert.equal((await request('members?q=가상원우', reader)).length, 50)
      return performance.now() - start
    }),
  )
  durations.sort((a, b) => a - b)
  console.log(
    'PASS 50 simultaneous directory readers on localhost; p95',
    Math.round(durations[Math.ceil(durations.length * 0.95) - 1]),
    'ms',
  )
  const page1 = await request('members?q=가상원우', peer)
  const page2 = await request('members?q=가상원우&page=1', peer)
  assert.equal(page1.length, 50)
  assert.equal(new Set([...page1, ...page2].map((m) => m.id)).size, 100)
  console.log(
    'PASS 1,000-member fixture, directory pagination, account/album/site quotas and private PDF egress budget',
  )
  await request('logout', peer, {})
  await request('state', peer, undefined, 401)
  console.log(
    'PASS instant signup, Kakao-only admin access, CSRF, directory privacy, real WebP storage/read, concurrent quotas, event participation, inbox, push access, suspension and logout',
  )
} finally {
  await transaction(async (db) => {
    await db.query(
      'delete from attachments where post_id in (select id from posts where author=any($1::uuid[]))',
      [created],
    )
    const { rows } = await db.query('select id from photos where owner=any($1::uuid[])', [created])
    testObjects.push(
      ...rows.flatMap((p) => ['.webp', '.thumb.webp'].map((s) => 'community/photos/' + p.id + s)),
    )
    for (const table of ['audits', 'interactions', 'photos', 'posts', 'requests']) {
      const col = {
        audits: 'actor',
        interactions: 'member_id',
        photos: 'owner',
        posts: 'author',
        requests: 'owner',
      }[table]
      await db.query('delete from ' + table + ' where ' + col + '=any($1::uuid[])', [created])
    }
    await db.query('delete from members where id=any($1::uuid[])', [created])
  })
  for (const key of testObjects) await removePrivate(key)
  await database().end()
}
