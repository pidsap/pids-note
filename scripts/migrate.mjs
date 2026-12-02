import { migrationFiles } from './migration-files.mjs'
import { database, transaction } from '../server/db.mjs'
if (process.env.MIGRATION_DATABASE_URL) process.env.DATABASE_URL = process.env.MIGRATION_DATABASE_URL
try {
  await transaction(async (db) => {
    await db.query('select pg_advisory_xact_lock(92345811)')
    await db.query(
      'create table if not exists public.community_migrations (name text primary key, checksum text not null)',
    )
    for (const { name, sql, hash } of await migrationFiles()) {
      const { rows } = await db.query('select checksum from public.community_migrations where name=$1', [name])
      if (rows.length) {
        if (rows[0].checksum !== hash) throw new Error('Changed migration: ' + name)
        continue
      }
      await db.query(sql)
      await db.query('insert into public.community_migrations values ($1,$2)', [name, hash])
      console.log('Applied', name)
    }
  })
} finally {
  await database().end()
}
