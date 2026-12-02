-- Retire private files atomically with their post. Existing cleanup jobs remove the objects.
create function community.delete_content(session_digest text, post_kind text, post_id uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare
  staff_id uuid;
  material_id uuid;
begin
  select m.id into staff_id from community.sessions s join community.members m on m.id=s.member_id
    where s.digest=session_digest and s.expires_at>now() and m.role='super_admin'
      and m.consent is not null and m.status in ('active','alumni');
  if staff_id is null or post_kind not in ('notice','class','album') then return false; end if;

  if post_kind='album' then
    perform pg_advisory_xact_lock(92345812);
  else
    perform pg_advisory_xact_lock(92345813);
  end if;
  perform 1 from community.posts p where p.id=delete_content.post_id and p.kind=post_kind for update;
  if not found then return false; end if;

  update community.photos set ready=false, album=null where album=delete_content.post_id;
  delete from community.attachments a where a.post_id=delete_content.post_id returning a.id into material_id;
  if material_id is not null then
    insert into community.pending_class_files(id,bytes) values(material_id,0);
  end if;
  delete from community.inbox where href=case post_kind
    when 'notice' then '/app/notices/' when 'class' then '/app/classes/' else '/app/gallery?album=' end || post_id::text;
  delete from community.posts p where p.id=delete_content.post_id;
  insert into community.audits(actor,action,target) values(staff_id,post_kind || ' 삭제',post_id::text);
  return true;
end;
$$;
revoke all on function community.delete_content(text,text,uuid) from public;
