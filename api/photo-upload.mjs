import { appOrigin, rateLimit, requireValue, transaction } from '../server/db.mjs'
import { body, privateHeaders, sendError } from '../server/http.mjs'
import { actor, albumAccess, pathFor } from '../server/media.mjs'
import { writePrivate } from '../server/storage.mjs'

const kb = 1000
export const photoLimits = {
  side: 1440,
  bytes: 300 * kb,
  perMember: 40,
  perAlbum: 80,
  totalBytes: 500 * 1000 * kb,
}
async function upload(req, body) {
  const album = body.album || null
  await transaction(async (db) => {
    const u = await actor(db, req)
    if (album) await rateLimit(db, 'album-photo:' + u.id, photoLimits.perMember + 20, 600)
    else await rateLimit(db, 'photo:' + u.id, 15, 600)
    if (album) await albumAccess(db, u, album)
  })
  requireValue(typeof body.image === 'string' && body.image.length <= 650000, 413)
  const image = Buffer.from(body.image, 'base64')
  const { default: sharp } = await import('sharp')
  const pipeline = sharp(image, { limitInputPixels: 4000000, failOn: 'warning' })
  const meta = await pipeline.metadata().catch(() => null)
  requireValue(meta && ['webp','jpeg','png'].includes(meta.format) && (meta.pages || 1) === 1 &&
    meta.width * meta.height <= 4000000, 400, '사진을 읽을 수 없습니다. 다른 사진을 선택해 주세요.')
  let data, preview
  for (const side of album ? [photoLimits.side, 1080, 800] : [320]) {
    data = await pipeline.clone().rotate().resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true }).webp({ quality: 68 }).toBuffer()
    preview = album ? await sharp(data).resize({width:320,height:320,fit:'inside',withoutEnlargement:true}).webp({quality:55}).toBuffer() : null
    if (data.length + (preview?.length ?? 0) <= photoLimits.bytes) break
  }
  const storedBytes = data.length + (preview?.length ?? 0)
  requireValue(storedBytes <= photoLimits.bytes,413,'미리보기를 포함해 사진 한 장당 300KB까지 저장할 수 있습니다.')
  const id = await transaction(async (db) => {
    const u = await actor(db, req)
    if (album) await albumAccess(db, u, album)
    await db.query('select pg_advisory_xact_lock(92345812)')
    const {
      rows: [usage],
    } = await db.query(
      `select coalesce(sum(bytes),0)::int as bytes,
      count(*) filter(where owner=$1 and album is not null)::int as mine,
      count(*) filter(where album=$2)::int as album from photos`,
      [u.id, album],
    )
    requireValue(
      usage.bytes + storedBytes <= photoLimits.totalBytes &&
        (!album || (usage.mine < photoLimits.perMember && usage.album < photoLimits.perAlbum)),
      409,
      '사진 보관 한도에 도달했습니다.',
    )
    const {
      rows: [photo],
    } = await db.query('insert into photos(owner,album,bytes,preview_bytes) values($1,$2,$3,$4) returning id', [
      u.id,
      album,
      storedBytes,
      preview?.length ?? 0,
    ])
    return photo.id
  })
  // Pending reservations remain charged until deletion succeeds, including a timed-out Blob write.
  await writePrivate(pathFor(id), data, 'image/webp')
  if(preview)await writePrivate(pathFor(id,true),preview,'image/webp')
  await transaction(async (db) => {
    const u = await actor(db, req)
    if (album) await albumAccess(db, u, album)
    else {
      await db.query('select id from members where id=$1 for update', [u.id])
      await db.query('update photos set ready=false where owner=$1 and album is null and ready', [u.id])
      await db.query(
        "update members set profile=profile || jsonb_build_object('avatar',$1::text) where id=$2",
        [id, u.id],
      )
    }
    requireValue(
      (await db.query('update photos set ready=true where id=$1 and owner=$2', [id, u.id])).rowCount,
      409,
    )
  })
  return { id }
}

export default async function handler(req, res) {
  privateHeaders(res)
  try {
    requireValue(req.method === 'POST', 405)
    requireValue(req.headers.origin === appOrigin(), 403)
    const result = await upload(req, await body(req, 660000))
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify(result))
  } catch (error) {
    sendError(res, error)
  }
}
