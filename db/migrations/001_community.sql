create schema community;
revoke all on schema community from public;
set local search_path = community, pg_catalog;

create table members (
  id uuid primary key default gen_random_uuid(),
  kakao_subject text unique not null,
  name text not null default '', cohort text not null default '',
  role text not null default 'member' check (role in ('member','super_admin')),
  status text not null default 'new' check (status in ('new','pending','active','alumni','suspended','withdrawn')),
  joined_at timestamptz not null default now(),
  profile jsonb not null default '{}',
  privacy jsonb not null default '{"phone":"hidden","email":"hidden","company":"hidden"}',
  preferences jsonb not null default '{"noticePush":true,"eventPush":true,"classPush":true}',
  consent jsonb,
  totp_secret text, last_totp_counter bigint
);
create table sessions (
  digest text primary key, member_id uuid not null references members on delete cascade,
  expires_at timestamptz not null, verified_at timestamptz not null default now(),
  mfa boolean not null default false, enrollment text, failures integer not null default 0
);
create index sessions_owner on sessions(member_id);
create table oauth_states (digest text primary key, expires_at timestamptz not null, return_path text not null);
create table posts (
  id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('notice','class','event','album')),
  author uuid not null references members, cohort text not null, status text not null,
  payload jsonb not null, created_at timestamptz not null default now()
);
create index posts_feed on posts(cohort,kind,created_at desc);
create table interactions (
  post_id uuid references posts on delete cascade, member_id uuid references members on delete cascade,
  status text not null, updated_at timestamptz not null default now(), primary key(post_id,member_id)
);
create table inbox (
  id uuid primary key default gen_random_uuid(), owner uuid not null references members on delete cascade,
  kind text not null, title text not null, body text not null, href text not null,
  created_at timestamptz not null default now(), seen boolean not null default false
);
create index inbox_feed on inbox(owner,created_at desc);
create table subscriptions (
  id uuid primary key default gen_random_uuid(), owner uuid not null references members on delete cascade,
  session_digest text not null references sessions on delete cascade, endpoint text not null unique,
  keys jsonb not null
);
create table deliveries (
  notification uuid references inbox on delete cascade, subscription uuid references subscriptions on delete cascade,
  attempts int not null default 0, next_attempt timestamptz not null default now(), primary key(notification,subscription)
);
create index due_deliveries on deliveries(next_attempt);
create table photos (
  id uuid primary key default gen_random_uuid(), owner uuid not null references members,
  album uuid references posts, bytes integer not null check(bytes between 1 and 300000),
  ready boolean not null default false, created_at timestamptz not null default now()
);
create unique index one_avatar on photos(owner) where album is null and ready;
create index album_photos on photos(album, created_at);
create table requests (id uuid primary key default gen_random_uuid(), owner uuid not null references members, kind text not null, description text not null, created_at timestamptz not null default now());
create table audits (id uuid primary key default gen_random_uuid(), actor uuid references members, action text not null, target text not null, created_at timestamptz not null default now());
create table settings (key text primary key, value text not null);
