import { readFile } from 'node:fs/promises'
import { database, transaction } from '../server/db.mjs'
import { randomUUID } from 'node:crypto'
import { put, get, del } from '@vercel/blob'
import { verifyMigrations } from './migration-files.mjs'
export async function verifyLive() {
  try {
    await transaction(async (db) => {
      await verifyMigrations(db)
      const check = await readFile(new URL('../db/check-runtime-role.sql', import.meta.url), 'utf8')
      const { rows: [access] } = await db.query(check)
      if (!access.least_privilege)
        throw new Error('운영 DB 역할 또는 마이그레이션을 확인하세요.')
    })
    // Check the linked store even when it contains no member files.
    const marker = randomUUID()
    const probe = await put('preflight/' + marker + '.txt', marker, {
      access: 'private',
      addRandomSuffix: false,
      contentType: 'text/plain',
    })
    try {
      const authorized = await get(probe.pathname, { access: 'private', useCache: false })
      if (authorized?.statusCode !== 200 || await new Response(authorized.stream).text() !== marker)
        throw new Error('비공개 Blob 인증 읽기 실패')
      const direct = await fetch(probe.url, { redirect: 'manual', signal: AbortSignal.timeout(8000) })
      await direct.body?.cancel()
      if (![401, 403, 404].includes(direct.status)) throw new Error('Blob 익명 접근 차단을 확인하세요.')
    } finally {
      await del(probe.url)
    }
    console.log('운영 DB 역할과 비공개 Blob 쓰기·인증 읽기·익명 차단·삭제 확인')
  } finally {
    await database().end()
  }
}

if (import.meta.main) {
  await import('./preflight.mjs')
  await verifyLive()
}
