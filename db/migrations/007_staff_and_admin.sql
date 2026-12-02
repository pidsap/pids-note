create table community.staff_invitations (
  digest text primary key,
  expires_at timestamptz not null
);

-- The web role can call this operation but cannot update members.role directly.
create function community.grant_member_admin(session_digest text, target_id uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare
  actor_id uuid;
begin
  select m.id into actor_id from community.sessions s
  join community.members m on m.id=s.member_id
  where s.digest=session_digest and s.expires_at>now()
    and m.role='super_admin' and m.status in ('active','alumni') and m.consent is not null
  for share of m,s;
  if actor_id is null or actor_id=target_id then return false; end if;

  update community.members set role='super_admin'
    where id=target_id and status in ('active','alumni') and role='member';
  if found then
    insert into community.audits(actor,action,target) values(actor_id,'관리자 권한 부여',target_id::text);
    return true;
  end if;
  return exists(select 1 from community.members where id=target_id
    and role='super_admin' and status in ('active','alumni'));
end;
$$;
revoke all on function community.grant_member_admin(text,uuid) from public;
