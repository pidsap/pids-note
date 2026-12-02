-- A single optional PDF supplied by the operator for an existing notice or class.
create table community.attachments (
  id uuid primary key default gen_random_uuid(), post_id uuid not null unique references community.posts,
  filename text not null, bytes integer not null check(bytes between 1 and 3000000),
  ready boolean not null default false, created_at timestamptz not null default now()
);
