import { readPrivate, removePrivate } from './storage.mjs'
import { chargeDownload, identity, authorized, requireValue, transaction } from './db.mjs'

export const pathFor = (id, preview = false) => 'community/photos/' + id + (preview ? '.thumb.webp' : '.webp')
export async function actor(db, req) {
  const u = await identity(db, req)
  authorized(u)
  return u
}
export async function albumAccess(db, u, id) {
  const { rowCount } = await db.query(
    "select 1 from posts where id=$1 and kind='album' and status='published' and (cohort='' or cohort=$2 or $3)",
    [id, u.cohort, u.role === 'super_admin'],
  )
  requireValue(rowCount, 404)
}
export async function readPhoto(req, res, id, wantsPreview, download = false) {
  const preview = await transaction(async (db) => {
    const u = await actor(db, req)
    const {
      rows: [photo],
    } = await db.query('select owner,album,bytes,preview_bytes from photos where id=$1 and ready', [id])
    requireValue(photo, 404)
    if (download) requireValue(photo.album, 404)
    if (photo.album) await albumAccess(db, u, photo.album)
    else
      requireValue(
        (
          await db.query(
            "select 1 from members where id=$1 and consent is not null and status in ('active','alumni') and profile->>'avatar'=$2 and (preferences->>'directoryHidden' is distinct from 'true' or id=$3 or $4)",
            [photo.owner, id, u.id, u.role === 'super_admin'],
          )
        ).rowCount,
        404,
      )
    const usePreview = Boolean(!download && wantsPreview && photo.preview_bytes)
    await chargeDownload(db, u.id, usePreview ? photo.preview_bytes : photo.bytes-photo.preview_bytes)
    return usePreview
  })
  const bytes = await readPrivate(pathFor(id,preview))
  if (download) {
    // id has already matched a UUID row. Both file names are safe to save across browsers.
    res.setHeader('Content-Disposition', 'attachment; filename="photo-' + id + '.webp"; filename*=UTF-8\'\'' + encodeURIComponent('원우수첩-사진-' + id + '.webp'))
  }
  res.setHeader('Content-Type', 'image/webp')
  res.end(bytes)
}
export async function deletePhoto(db, u, id) {
  authorized(u)
  const {
    rows: [photo],
  } = await db.query('select owner,album from photos where id=$1 and ready for update', [id])
  requireValue(photo && (u.id === photo.owner || u.role === 'super_admin'), 404)
  await db.query('update photos set ready=false where id=$1', [id])
  if (!photo.album)
    await db.query("update members set profile=profile-'avatar' where id=$1 and profile->>'avatar'=$2", [
      photo.owner,
      id,
    ])
  return {}
}
export async function deleteAlbumPhotos(db, user, album, ids) {
  authorized(user)
  const validId = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  requireValue(validId(album) && Array.isArray(ids) && ids.length > 0 && ids.length <= 80 && ids.every(validId))
  await albumAccess(db, user, album)
  const uniqueIds = [...new Set(ids.map(id => id.toLowerCase()))]
  // Missing photos have already been removed. Repeating a successful request is safe.
  const {rows} = await db.query(
    'select id, owner, album from photos where id=any($1::uuid[]) and ready order by id for update', [uniqueIds],
  )
  requireValue(rows.every(row => row.album === album.toLowerCase() && (row.owner === user.id || user.role === 'super_admin')), 404)
  if (rows.length) await db.query('update photos set ready=false where id=any($1::uuid[])', [rows.map(row => row.id)])
  return {}
}

export async function cleanReservations() {
  const { rows } = await transaction((db) =>
    db.query("select id,preview_bytes from photos where not ready and created_at<now()-interval '1 hour' limit 12"),
  )
  for (const row of rows) {
    await removePrivate(pathFor(row.id))
    if(row.preview_bytes)await removePrivate(pathFor(row.id,true))
    await transaction((db) => db.query('delete from photos where id=$1 and not ready', [row.id]))
  }
}
