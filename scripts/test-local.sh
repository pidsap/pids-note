#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
db_bin="$(pg_config --bindir)"
runtime_dir="$(mktemp -d /tmp/mba-neon-pg.XXXXXX)"
# The database only accepts connections through a mode-0700 directory.
service_pid=''
cleanup() {
  if [[ -n "$service_pid" ]]; then kill "$service_pid" 2>/dev/null || true; wait "$service_pid" 2>/dev/null || true; fi
  "$db_bin/pg_ctl" -D "$runtime_dir/db" stop -m fast >/dev/null 2>&1 || true
  rm -rf -- "$runtime_dir"
}
trap cleanup EXIT
"$db_bin/initdb" -D "$runtime_dir/db" -U mba -A trust >/dev/null
"$db_bin/pg_ctl" -D "$runtime_dir/db" -l "$runtime_dir/postgres.log" -o "-k $runtime_dir -h ''" start >/dev/null
export DATABASE_URL="postgresql:///postgres?host=$runtime_dir&user=mba"
export APP_ORIGIN="http://127.0.0.1:${TEST_HTTP_PORT:-4198}"
export LOCAL_MEDIA_DIR="$runtime_dir/media"
export CRON_SECRET="$(openssl rand -hex 32)"
node scripts/generate-vapid.mjs > "$runtime_dir/vapid.env"
set -a
source "$runtime_dir/vapid.env"
set +a
node scripts/migrate.mjs
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -qc "create role community_web login"
psql "$DATABASE_URL" -q -v runtime_role=community_web -f db/runtime-grants.sql
runtime_url="postgresql:///postgres?host=$runtime_dir&user=community_web"
[[ "$(psql "$runtime_url" -v ON_ERROR_STOP=1 -Atf db/check-runtime-role.sql)" == t ]]
DATABASE_URL="$runtime_url" node --input-type=module -e "import { database, transaction } from './server/db.mjs'; import {verifyMigrations} from './scripts/migration-files.mjs'; try { await transaction(verifyMigrations) } finally { await database().end() }"
echo 'PASS runtime database role cannot promote accounts, erase audit logs or write attachments'
psql "$DATABASE_URL" -qc "insert into community.members(kakao_subject,name,status,role,consent) values('oauth-test-successor','검수','active','super_admin','{}')"
DATABASE_URL="$runtime_url" node scripts/test-oauth.mjs
psql "$DATABASE_URL" -qc "delete from community.members where kakao_subject='oauth-test-successor'"
entry=(scripts/dev.mjs)
if [[ "${1:-}" == --browser || "${1:-}" == --push || "${1:-}" == --android ]]; then
  entry=(scripts/test-preview.mjs "$runtime_dir/dist")
fi
DATABASE_URL="$runtime_url" node "${entry[@]}" > "$runtime_dir/server.log" 2>&1 &
service_pid=$!
for _ in {1..150}; do
  kill -0 "$service_pid" || { cat "$runtime_dir/server.log"; exit 1; }
  if curl --silent --fail "$APP_ORIGIN/api/account" >/dev/null; then break; fi
  sleep .2
done
node scripts/test-api.mjs
node scripts/test-push-retry.mjs
if [[ "${1:-}" == --browser ]]; then
  node scripts/release-smoke.mjs "$APP_ORIGIN"
  node scripts/test-browser.mjs
fi
if [[ "${1:-}" == --push ]]; then xvfb-run -a node scripts/test-push.mjs; fi
if [[ "${1:-}" == --android ]]; then node scripts/test-push.mjs --android; fi
