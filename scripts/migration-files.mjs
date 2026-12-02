import { readdir, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const directory = new URL('../db/migrations/', import.meta.url)
export async function migrationFiles() {
  const names = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()
  return Promise.all(names.map(async name => {
    const sql = await readFile(new URL(name, directory), 'utf8')
    return { name, sql, hash: createHash('sha256').update(sql).digest('hex') }
  }))
}
export async function verifyMigrations(db) {
  const { rows } = await db.query('select name, checksum from public.community_migrations')
  const applied = new Map(rows.map(row => [row.name, row.checksum]))
  for (const { name, hash } of await migrationFiles()) {
    if (applied.get(name) !== hash) throw new Error('DB migration missing or changed: ' + name)
  }
}
