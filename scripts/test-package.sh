#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/source/.vercel" "$work/cli"
# A source-only build cannot fall back to local credentials, installed libraries or the developer's dist.
cp -r api db public scripts server src "$work/source/"
cp package*.json index.html tsconfig*.json vite.config.ts tokens.css vercel.json "$work/source/"
cd "$work/source"
cat > .vercel/project.json <<'JSON'
{"orgId":"team_local_qa","projectId":"prj_local_qa","projectName":"community-qa","settings":{"framework":"vite","nodeVersion":"24.x","createdAt":1790000000000}}
JSON
node scripts/generate-vapid.mjs > .vercel/.env.preview.local
cat >> .vercel/.env.preview.local <<'ENV'
APP_ORIGIN=https://qa.example.invalid
DATABASE_URL=postgres://fixture:fixture@qa.neon.tech/qa?sslmode=require
KAKAO_CLIENT_ID=fixture
KAKAO_CLIENT_SECRET=fixture
KAKAO_APP_ID=1
BLOB_READ_WRITE_TOKEN=fixture
ENV
{
  echo "CRON_SECRET=$(openssl rand -hex 32)"
} >> .vercel/.env.preview.local
CI=1 vercel build --global-config "$work/cli"
mv .vercel/output "$work/output"
cd "$work/output/functions/api"
for name in community photo-upload; do
  (
    cd "$name.func"
    bytes=$(find . -type f -printf '%s\n' | awk '{ total += $1 } END {print total}')
    echo "$name function: $bytes bytes"
    node --input-type=module -e 'await import("./api/"+process.argv[1]+".mjs")' "$name"
    if [[ "$name" == community ]]; then
      [[ "$bytes" -lt 3000000 && ! -e node_modules/sharp ]]
    else
      [[ "$bytes" -lt 25000000 ]]
      node --input-type=module -e "import sharp from 'sharp'; await sharp({create:{width:1,height:1,channels:3,background:'white'}}).webp().toBuffer()"
    fi
  )
done
