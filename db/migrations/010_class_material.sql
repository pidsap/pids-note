-- Pending uploads and superseded Blob objects are invisible to downloads.
create table community.pending_class_files (
  id uuid primary key default gen_random_uuid(),
  owner uuid, bytes integer not null check (bytes between 0 and 3000000),
  created_at timestamptz not null default now()
);

create function community.publish_class_file(session_digest text, class_id uuid, file_id uuid, file_name text)
returns text language plpgsql security definer set search_path = pg_catalog as $$
declare
  file_bytes integer;
  old_id uuid;
begin
  perform pg_advisory_xact_lock(92345813);
  select f.bytes into file_bytes from community.pending_class_files f
  join community.sessions s on s.member_id=f.owner join community.members m on m.id=s.member_id
  where f.id=file_id and s.digest=session_digest and s.expires_at>now()
    and m.role='super_admin' and m.status in ('active','alumni') and m.consent is not null
    and exists(select 1 from community.posts where id=class_id and kind='class')
  for update of f;
  if not found then return 'denied'; end if;
  if file_bytes<8 or length(file_name) not between 1 and 150 then return 'invalid'; end if;
  if (select coalesce(sum(bytes),0) from community.attachments where post_id<>class_id)+file_bytes>100000000 then
    return 'quota';
  end if;
  delete from community.attachments where post_id=class_id returning id into old_id;
  if old_id is not null then
    insert into community.pending_class_files(id,bytes) values(old_id,0);
  end if;
  insert into community.attachments(id,post_id,filename,bytes,ready) values(file_id,class_id,file_name,file_bytes,true);
  delete from community.pending_class_files where id=file_id;
  return 'ok';
end;
$$;
revoke all on function community.publish_class_file(text,uuid,uuid,text) from public;
