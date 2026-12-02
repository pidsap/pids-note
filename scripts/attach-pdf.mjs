import { open } from 'node:fs/promises'
import { basename } from 'node:path'
import { database, transaction } from '../server/db.mjs'
import { writePrivate, removePrivate } from '../server/storage.mjs'
if (process.env.MIGRATION_DATABASE_URL) process.env.DATABASE_URL = process.env.MIGRATION_DATABASE_URL
const [postId, path] = process.argv.slice(2)
if (!postId || !path) throw new Error('Usage: npm run attach:pdf -- <post UUID> <PDF path>')
const handle = await open(path, 'r')
let data
try {
  const { size } = await handle.stat()
  if (size < 8 || size > 3000000) throw new Error('PDF must be at most 3 MB')
  data = await handle.readFile()
} finally {
  await handle.close()
}
if (data.subarray(0, 5).toString() !== '%PDF-') throw new Error('A PDF file is required')
let id
try {
  id = await transaction(async (db) => {
    await db.query('select pg_advisory_xact_lock(92345813)')
    const {
      rows: [stats],
    } = await db.query('select coalesce(sum(bytes),0)::int as bytes from attachments')
    if (stats.bytes + data.length > 100000000) throw new Error('Attachments reached 100 MB')
    const {
      rows: [f],
    } = await db.query(
      `insert into attachments(post_id,filename,bytes)
      select id,$2,$3 from posts where id=$1 and kind in ('notice','class') returning id`,
      [postId, basename(path).slice(0, 150), data.length],
    )
    if (!f) throw new Error('Unknown notice or class')
    return f.id
  })
  await writePrivate('community/attachments/' + id + '.pdf', data, 'application/pdf')
  await transaction((db) => db.query('update attachments set ready=true where id=$1', [id]))
} catch (e) {
  if (id) {
    await removePrivate('community/attachments/' + id + '.pdf')
    await transaction((db) => db.query('delete from attachments where id=$1 and not ready', [id]))
  }
  throw e
} finally {
  await database().end()
}
