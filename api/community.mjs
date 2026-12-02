import { body, privateHeaders, sendError } from '../server/http.mjs'
import { classUpload, cleanClassFiles, saveClassWithFile, sendAttachment } from '../server/attachments.mjs'
import { accountAction, accountView, validStaffInvitation } from '../server/account.mjs'
import {
  appOrigin,
  admin,
  authorized,
  cookie,
  digest,
  identity,
  rateLimit,
  readCookie,
  requireValue,
  transaction,
} from '../server/db.mjs'
import { change, directory, snapshot, visibilitySQL } from '../server/community.mjs'
import { kakaoCallback, kakaoStart } from '../server/oauth.mjs'
import { cleanReservations, deleteAlbumPhotos, deletePhoto, readPhoto } from '../server/media.mjs'
import { dispatch, pushAction } from '../server/push.mjs'

export default async function handler(req, res) {
  privateHeaders(res)
  let url, path
  try {
    url = new URL(req.url, appOrigin())
    path =
      url.pathname === '/api/community'
        ? url.searchParams.get('route') || ''
        : url.pathname.replace(/^\/api\//, '')
    let result
    if (path === 'admin-entry' || url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
      requireValue(['GET', 'HEAD'].includes(req.method), 405)
      const account = readCookie(req, 'session')
        ? await transaction(async db => accountView(await identity(db, req)))
        : accountView(null)
      if (account.session?.role !== 'super_admin') {
        return res.writeHead(302, { Location: account.session ? '/app' : '/auth/login' }).end()
      }
      // Let the app handle first-use consent before mounting the admin screen.
      const shell = await fetch(new URL('/index.html', appOrigin()), { redirect: 'error', signal: AbortSignal.timeout(8000) })
      requireValue(shell.ok && shell.headers.get('content-type')?.includes('text/html'), 503)
      return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(req.method === 'HEAD' ? undefined : await shell.text())
    }
    if (req.method === 'GET' && path === 'auth/kakao') return await kakaoStart(req, res, url)
    if (req.method === 'GET' && path === 'auth/callback') return await kakaoCallback(req, res, url)
    if (req.method === 'GET' && path === 'jobs/push') {
      requireValue(
        process.env.CRON_SECRET?.length >= 32 &&
          req.headers.authorization === 'Bearer ' + process.env.CRON_SECRET,
        401,
      )
      result = await dispatch()
      await cleanReservations()
      await cleanClassFiles()
    } else if (req.method === 'GET' && path.startsWith('attachment/'))
      return await sendAttachment(req, res, path.slice(11), identity)
    else if (req.method === 'GET' && path.startsWith('photo/')) return await readPhoto(req, res, path.slice(6),url.searchParams.get('size')==='preview', url.searchParams.get('download')==='1')
    else if (req.method === 'GET' && ['account', 'view'].includes(path) && !readCookie(req, 'session')) {
      const account = accountView()
      result = path === 'account' ? account : { account, state: null }
    } else if (req.method === 'GET')
      result = await transaction(async (db) => {
        const u = await identity(db, req)
        if (path === 'account') return accountView(u)
        if (path === 'view') {
          const account = accountView(u)
          const view = (url.searchParams.get('path') || '/app').slice(0, 128)
          const adminView = /^\/admin(?:\/|$)/.test(view)
          const state = account.stage === 'ready' && (!adminView || u.role === 'super_admin') ? await snapshot(db, u, view, true) : null
          return { account, state }
        }
        authorized(u)
        if (path === 'state') return snapshot(db, u, (url.searchParams.get('view') || '/app').slice(0, 128))
        if (path === 'class-calendar') {
          const month = url.searchParams.get('month') ?? ''
          requireValue(/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month))
          const {rows} = await db.query(
            `select p.id,p.status,p.payload->>'date' as date,p.payload->>'title' as title,
              p.payload->>'startsAt' as "startsAt",p.payload->>'endsAt' as "endsAt",p.payload->>'place' as place
            from posts p where p.kind='class' and ($3 or (${visibilitySQL}))
            and p.payload->>'date' between to_char($1::date-6,'YYYY-MM-DD')
            and to_char($1::date+interval '1 month 5 days','YYYY-MM-DD')`,
            [month+'-01',u.cohort,u.role==='super_admin'],
          )
          return rows
        }
        if (path === 'members') {
          await rateLimit(db, 'directory:' + u.id, 60)
          const page = Number(url.searchParams.get('page') || 0)
          requireValue(Number.isInteger(page) && page >= 0 && page <= 100)
          return directory(
            db,
            u,
            url.searchParams.get('id'),
            url.searchParams.get('q') || '',
            page,
            url.searchParams.get('management') === '1',
            url.searchParams.get('status') || '',
            url.searchParams.get('cohort') || '',
          )
        }
        if (path === 'album') {
          const { rows } = await db.query(
            `select f.id, (f.owner=$3 or $4) as "canDelete",
               case when m.preferences->>'directoryHidden'='true' then '비공개 회원'
                    when m.status='withdrawn' then '탈퇴 회원'
                    else coalesce(nullif(m.name,''),'원우') end as "authorName"
             from photos f join posts p on p.id=f.album left join members m on m.id=f.owner where f.ready and p.id=$1 and p.kind='album' and p.status='published' and (p.cohort='' or p.cohort=$2 or $4) order by f.created_at desc, f.id limit 80`,
            [url.searchParams.get('id'), u.cohort, u.id, u.role === 'super_admin'],
          )
          return rows
        }
        requireValue(false, 404)
      })
    else {
      requireValue(req.method === 'POST', 405)
      requireValue(req.headers.origin === appOrigin(), 403)
      if (path === 'upload') {
        res.writeHead(307, { Location: '/api/upload' }).end()
        return
      }
      if (path === 'saveClassWithFile') {
        await transaction(async db => admin(await identity(db, req)))
        result = await saveClassWithFile(req, await body(req, 4020000))
      } else {
        const b = await body(req, path === 'classFilePart' ? 2670000 : 20000)
        result = await transaction(async (db) => {
          const u = await identity(db, req)
          if (path === 'staff-link') {
            admin(u)
            const { rows: [link] } = await db.query('select secret from community.staff_signup_link')
            return { url: appOrigin() + '/staff#' + link.secret }
          }
          if (path === 'staff-invite') {
            const invitation = b.invitation ?? readCookie(req, 'staffInvite')
            const valid = await validStaffInvitation(db, invitation)
            if (b.invitation !== undefined) res.setHeader('Set-Cookie', cookie('staffInvite', valid ? invitation : '', valid ? 86400 : 0))
            return { valid }
          }
          if (path === 'accept-staff-invite') {
            requireValue(u, 401)
            requireValue(b.confirmed === true && Object.keys(b).length === 1)
            if (u.role === 'super_admin' && u.profile.isStaff && ['active','alumni','registering'].includes(u.status)) return {}
            await rateLimit(db, 'staff-invite:' + u.id, 12, 600)
            const {rows:[accepted]} = await db.query('select community.accept_staff_invite($1,$2) as ok',
              [u.digest, readCookie(req, 'staffInvite')])
            requireValue(accepted.ok, 403, '교직원 초대 링크 전체를 다시 열어 주세요.')
            res.setHeader('Set-Cookie', cookie('staffInvite', '', 0))
            return {}
          }
          if (path === 'logout') {
            await db.query('delete from sessions where digest=$1', [digest(readCookie(req, 'session'))])
            res.setHeader('Set-Cookie', [cookie('session', '', 0), cookie('staffInvite', '', 0)])
            return {}
          }
          if (path === 'register' || path === 'register-staff') {
            const result = await accountAction(db, u, path, b, readCookie(req, 'staffInvite'))
            res.setHeader('Set-Cookie', cookie('staffInvite', '', 0))
            return result
          }
          if (path === 'onboard' || path === 'withdrawSelf') return accountAction(db, u, path, b)
          authorized(u)
          await rateLimit(db, 'write:' + u.id, 100)
          if (['submitEvent', 'notify', 'request'].includes(path))
            await rateLimit(db, path + ':' + u.id, 5, 600)
          if (['beginClassFile','classFilePart','finishClassFile'].includes(path)) return classUpload(db,u,path,b)
          if (path === 'deleteAlbumPhotos') return deleteAlbumPhotos(db, u, b.album, b.ids)
          if (path === 'deletePhoto') return deletePhoto(db, u, b.id)
          if (['pushTest', 'pushCheck', 'subscribe', 'unsubscribe'].includes(path))
            return pushAction(db, u, path, b)
          return change(db, u, path, b)
        })
      }
    }
    if (req.method === 'POST' && path === 'withdrawSelf') res.setHeader('Set-Cookie', [cookie('session', '', 0), cookie('staffInvite', '', 0)])
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(result))
  } catch (e) {
    if (['auth/callback','auth/kakao'].includes(path) && req.headers.accept?.includes('text/html')) {
      const staff = url.searchParams.get('state')?.startsWith('staff.') || ['/staff','/auth/staff'].includes(url.searchParams.get('next'))
      const entry = staff ? '/staff' : '/auth/login'
      const reason = e.status === 403 ? 'unavailable' : 'retry'
      return res.writeHead(303, { Location: entry + '?login=' + reason }).end()
    }
    sendError(res, e)
  }
}
