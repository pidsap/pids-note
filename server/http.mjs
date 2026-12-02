import { ApiError, requireValue } from './db.mjs'

export async function body(req, limit) {
  requireValue(req.headers['content-type']?.split(';')[0] === 'application/json', 415)
  requireValue(Number(req.headers['content-length'] || 0) <= limit, 413)
  let value = req.body
  if (value === undefined) {
    const chunks = []
    let bytes = 0
    for await (const chunk of req) {
      bytes += chunk.length
      requireValue(bytes <= limit, 413)
      chunks.push(chunk)
    }
    value = Buffer.concat(chunks).toString('utf8')
  }
  if (typeof value === 'string') {
    requireValue(Buffer.byteLength(value) <= limit, 413)
    try {
      value = JSON.parse(value)
    } catch {
      throw new ApiError(400, '요청 형식이 올바르지 않습니다.')
    }
  }
  requireValue(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Buffer.byteLength(JSON.stringify(value)) <= limit,
  )
  return value
}
export function privateHeaders(res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
}

export function sendError(res, e) {
  res.statusCode =
    e instanceof ApiError ? e.status : e.code === '22P02' || e instanceof RangeError ? 400 : 500
  if (res.statusCode === 500) console.error('Community API failure', e.code || e.name)
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify({ error: e instanceof ApiError ? e.message : '요청을 처리하지 못했습니다.' }))
}
