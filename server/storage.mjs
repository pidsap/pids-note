import { put, get, del } from '@vercel/blob'
import { createReadStream } from 'node:fs'
import { Readable } from 'node:stream'
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { join, dirname, isAbsolute, relative, resolve } from 'node:path'
import { requireValue } from './db.mjs'

function localPath(key) {
  requireValue(/^community\/(photos|attachments)\/[a-f0-9-]{36}\.(webp|thumb\.webp|pdf)$/.test(key))
  const dir = process.env.LOCAL_MEDIA_DIR
  if (!dir) return null
  requireValue(
    !process.env.VERCEL &&
      isAbsolute(dir) && relative(process.cwd(),resolve(dir)).startsWith('..' + '/') &&
      ['localhost', '127.0.0.1'].includes(new URL(process.env.APP_ORIGIN).hostname),
    503,
  )
  return join(dir, key)
}
export async function writePrivate(key, data, contentType, allowOverwrite = false) {
  const path = localPath(key)
  if (path) {
    await mkdir(dirname(path), { recursive: true, mode: 0o700 })
    await writeFile(path, data, { flag: allowOverwrite ? 'w' : 'wx', mode: 0o600 })
    return
  }
  await put(key, data, { access: 'private', contentType, addRandomSuffix: false, allowOverwrite })
}
export async function readPrivate(key) {
  const path = localPath(key)
  if (path) return readFile(path)
  const blob = await get(key, { access: 'private', useCache: false })
  requireValue(blob?.statusCode === 200, 404)
  return Buffer.from(await new Response(blob.stream).arrayBuffer())
}
export async function removePrivate(key) {
  const path = localPath(key)
  if (path) await rm(path, { force: true })
  else await del(key)
}

export async function privateStream(key) {
  const path = localPath(key)
  if (path) return createReadStream(path)
  const blob = await get(key, { access: 'private', useCache: false })
  requireValue(blob?.statusCode === 200, 404)
  return Readable.fromWeb(blob.stream)
}
