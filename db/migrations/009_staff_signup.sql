-- The permanent staff link is shared by staff from the authenticated management screen.
create table community.staff_signup_link (
  singleton boolean primary key default true check (singleton),
  secret text not null
);
insert into community.staff_signup_link(secret)
values (replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''));

create function community.activate_staff(session_digest text, invitation text)
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
begin
  update community.members m set role='super_admin'
  from community.sessions s, community.staff_signup_link l
  where s.digest=session_digest and s.expires_at>now() and s.member_id=m.id
    and m.status='active' and m.consent is null and m.profile->>'isStaff'='true'
    and l.secret=invitation;
  return found;
end;
$$;
revoke all on function community.activate_staff(text,text) from public;
