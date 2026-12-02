-- Start a fresh membership only for a verified Kakao identity that voluntarily left.
-- The retired membership and its audit history retain their UUID.
create function community.rejoin_after_withdrawal(previous_member uuid)
returns uuid language plpgsql security definer set search_path = pg_catalog as $$
declare
  subject text;
  keep_hidden boolean;
  new_member uuid;
begin
  select m.kakao_subject, m.preferences->>'directoryHidden'='true'
    into subject, keep_hidden
    from community.members m
    where m.id=previous_member and m.status='withdrawn' and m.kakao_subject ~ '^[0-9]+$'
      and exists (select 1 from community.audits a where a.actor=m.id and a.target=m.id::text and a.action='본인 탈퇴')
    for update of m;
  if not found then return null; end if;

  update community.members set kakao_subject='withdrawn:' || previous_member::text where id=previous_member;
  insert into community.members(kakao_subject) values(subject) returning id into new_member;
  if keep_hidden then
    update community.members set preferences=preferences || jsonb_build_object('directoryHidden',true) where id=new_member;
  end if;
  return new_member;
end;
$$;
revoke all on function community.rejoin_after_withdrawal(uuid) from public;
