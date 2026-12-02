alter table community.requests add column status text not null default 'received'
  check (status in ('received','in_progress','completed','rejected'));
