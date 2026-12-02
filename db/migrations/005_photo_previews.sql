alter table community.photos add column preview_bytes integer not null default 0
  check (preview_bytes >= 0 and preview_bytes < bytes);
