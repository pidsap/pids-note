import { chargeDownload, authorized, admin, identity, rateLimit, requireValue, transaction } from './db.mjs'
import { change, visibilitySQL } from './community.mjs'
import { pipeline } from 'node:stream/promises'
import { privateStream, removePrivate, writePrivate } from './storage.mjs'
export async function download(user, db, id) {
  authorized(user)
  const {
    rows: [file],
  } = await db.query(
    `select a.id,a.filename,a.bytes from attachments a join posts p on p.id=a.post_id
    where a.id=$1 and a.ready and p.kind in ('notice','class') and ($3 or (${visibilitySQL}))`,
    [id, user.cohort, user.role === 'super_admin'],
  )
  requireValue(file, 404)
  await chargeDownload(db, user.id, file.bytes)
  return file
}
export async function sendAttachment(req, res, id, getUser) {
  const file = await transaction(async (db) => download(await getUser(db, req), db, id))
  const stream = await privateStream(pdfPath(file.id))
  res.setHeader('Content-Type', 'application/octet-stream')
  res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(file.filename))
  await pipeline(stream, res)
}

const pdfPath = id => 'community/attachments/' + id + '.pdf'

export async function saveClassWithFile(req, input) {
  const material = input.material
  const fileName = material?.name
  requireValue(typeof fileName === 'string' && fileName.length <= 150 &&
    !/[/\\\u0000-\u001f\u007f]/u.test(fileName) && /\.pdf$/i.test(fileName), 400, 'PDF 파일을 선택해 주세요.')
  requireValue(typeof material.base64 === 'string' && material.base64.length <= 4000000, 413, '수업 자료는 3MB까지 올릴 수 있습니다.')
  const bytes = Buffer.from(material.base64, 'base64')
  requireValue(bytes.length >= 8 && bytes.length <= 3000000 && bytes.subarray(0, 5).toString() === '%PDF-' &&
    bytes.toString('base64') === material.base64, 400, 'PDF 파일의 내용을 확인해 주세요.')

  const fileId = await transaction(async db => {
    const user = await identity(db, req)
    admin(user)
    return reserveClassFile(db, user, bytes.length)
  })
  await writePrivate(pdfPath(fileId), bytes, 'application/pdf')
  return transaction(async db => {
    const user = await identity(db, req)
    admin(user)
    const post = await change(db, user, 'saveClass', input)
    const { rows } = await db.query('select publish_class_file($1,$2,$3,$4) as result', [user.digest, post.id, fileId, fileName])
    requireValue(rows[0].result !== 'quota', 409, '수업 자료 저장 공간이 가득 찼습니다.')
    requireValue(rows[0].result === 'ok', 403)
    return post
  })
}

async function reserveClassFile(db, user, size) {
  await rateLimit(db, 'class-file:' + user.id, 12, 600)
  await db.query('select pg_advisory_xact_lock(92345813)')
  const reserved = await db.query('select coalesce(sum(bytes),0) as total from pending_class_files')
  requireValue(Number(reserved.rows[0].total) + size <= 100000000, 429, '처리 중인 자료가 많습니다. 잠시 후 다시 시도해 주세요.')
  const { rows } = await db.query('insert into pending_class_files(owner,bytes) values($1,$2) returning id', [user.id, size])
  return rows[0].id
}

const partSize = 2000000
export async function classUpload(db, user, action, input) {
  admin(user)
  if (action === 'beginClassFile') {
    requireValue(Number.isInteger(input.size) && input.size > 0, 400, '내용이 있는 파일을 선택해 주세요.')
    requireValue(input.size <= 10000000, 413, '수업 자료는 10MB까지 올릴 수 있습니다.')
    return { uploadId: await reserveClassFile(db, user, input.size) }
  }
  const { uploadId, part, base64, name } = input
  // Serialize edits to this reservation, including simultaneous submit and retry.
  requireValue(typeof uploadId === 'string' && /^[0-9a-f-]{36}$/.test(uploadId))
  await db.query('select pg_advisory_xact_lock(hashtextextended($1,0))', [uploadId])
  const {rows:[file]} = await db.query('select bytes from pending_class_files where id=$1 and owner=$2', [uploadId,user.id])
  if (!file && action === 'finishClassFile') {
    const {rows:[existing]} = await db.query('select post_id as id from attachments where id=$1 and ready', [uploadId])
    if (existing) return existing
  }
  requireValue(file, 404)
  if (action === 'classFilePart') {
    requireValue(Number.isInteger(part) && part >= 0 && part < Math.ceil(file.bytes / partSize))
    const expected = Math.min(partSize, file.bytes - part * partSize)
    requireValue(typeof base64 === 'string' && base64.length === 4 * Math.ceil(expected / 3))
    const contents = Buffer.from(base64,'base64')
    requireValue(contents.length === expected && contents.toString('base64') === base64)
    const saved = await db.query('insert into class_file_parts values($1,$2,$3) on conflict do nothing returning part', [uploadId,part,contents])
    if (!saved.rowCount) {
      const prior = await db.query('select 1 from class_file_parts where upload_id=$1 and part=$2 and contents=$3', [uploadId,part,contents])
      requireValue(prior.rowCount, 409, '파일을 다시 선택해 주세요.')
    }
    return {}
  }
  requireValue(typeof name === 'string' && name.trim() && name.length <= 150 && !/[/\\\u0000-\u001f\u007f]/u.test(name),400,'파일 이름을 확인해 주세요.')
  const { rows } = await db.query('select contents from class_file_parts where upload_id=$1 order by part', [uploadId])
  const bytes = Buffer.concat(rows.map(row => row.contents))
  requireValue(bytes.length === file.bytes, 409, '파일 전송이 끝나지 않았습니다. 다시 저장해 주세요.')
  const post = await change(db,user,'saveClass',input)
  await writePrivate(pdfPath(uploadId),bytes,'application/octet-stream',true)
  const published = await db.query('select publish_class_file($1,$2,$3,$4) as result', [user.digest,post.id,uploadId,name])
  requireValue(published.rows[0].result !== 'quota',409,'수업 자료 저장 공간이 가득 찼습니다.')
  requireValue(published.rows[0].result === 'ok',403)
  return post
}

export async function cleanClassFiles() {
  const { rows } = await transaction(db => db.query(
    "select id from pending_class_files where created_at<now()-interval '1 hour' order by created_at limit 12",
  ))
  for (const { id } of rows) {
    // Only retire files that are still unclaimed when the cleanup starts.
    await transaction(async db => {
      await db.query('select pg_advisory_xact_lock(hashtextextended($1,0))', [id])
      await db.query('select pg_advisory_xact_lock(92345813)')
      const retired = await db.query('delete from pending_class_files where id=$1 returning id', [id])
      if (retired.rowCount) await removePrivate(pdfPath(id))
    })
  }
}
