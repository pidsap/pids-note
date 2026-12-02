alter table community.members drop constraint members_status_check,
  add check (status in ('new','pending','registering','active','alumni','suspended','withdrawn'));

-- Accept an invitation on the membership already signed in on this browser.
create function community.accept_staff_invite(session_digest text, invitation text)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare
  account_id uuid;
  previous_role text;
begin
  select m.id, m.role into account_id, previous_role
  from community.members m join community.sessions s on s.member_id=m.id
  where s.digest=session_digest and s.expires_at>now() and m.status in ('active','alumni','registering')
    and exists (select 1 from community.staff_signup_link where secret=invitation)
  for update of m;
  if not found then return false; end if;
  if previous_role='member' then
    update community.members set role='super_admin',
      profile=profile || jsonb_build_object('isStaff',true) where id=account_id;
    insert into community.audits(actor,action,target)
      values(account_id,'교직원 초대 수락',account_id::text);
  end if;
  return true;
end;
$$;
revoke all on function community.accept_staff_invite(text,text) from public;

create or replace function community.activate_staff(session_digest text, invitation text)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
begin
  update community.members m set role='super_admin'
  from community.sessions s, community.staff_signup_link l
  where s.digest=session_digest and s.expires_at>now() and s.member_id=m.id
    and m.status in ('active','registering') and m.consent is null and m.profile->>'isStaff'='true'
    and l.secret=invitation;
  return found;
end;
$$;
