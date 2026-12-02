import { database, transaction } from '../server/db.mjs'
if (process.env.MIGRATION_DATABASE_URL) process.env.DATABASE_URL = process.env.MIGRATION_DATABASE_URL
const id = process.argv[2]
if (!id) throw new Error('사무국에서 확인한 회원의 UUID를 지정하세요.')
try {
  await transaction(async (db) => {
    await db.query('select pg_advisory_xact_lock(92345814)')
    if ((await db.query("select 1 from members where role='super_admin'")).rowCount)
      throw new Error('최초 관리자가 이미 있습니다.')
    const result = await db.query(
      "update members set role='super_admin',profile=profile || jsonb_build_object('isStaff',true),status='active' where id=$1 and role='member' and status in ('active','pending') returning id",
      [id],
    )
    if (!result.rowCount) throw new Error('가입한 일반 회원을 지정하세요.')
    await db.query('delete from sessions where member_id=$1', [id])
    await db.query("insert into audits(actor,action,target) values(null,'최초 관리자 지정',$1)", [id])
  })
  console.log('관리자 지정이 완료되었습니다. 카카오로 다시 로그인하세요.')
} finally {
  await database().end()
}
