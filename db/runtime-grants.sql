-- Apply as the migration owner to the dedicated application login.
\set ON_ERROR_STOP on
begin;
revoke all privileges on all tables in schema community from :"runtime_role";
alter default privileges in schema community revoke all privileges on tables from :"runtime_role";
grant select on public.community_migrations to :"runtime_role";
grant usage on schema community to :"runtime_role";
grant select on all tables in schema community to :"runtime_role";

grant insert (kakao_subject),
  update (name, cohort, status, profile, privacy, preferences, consent, totp_secret, last_totp_counter)
  on community.members to :"runtime_role";
grant insert on community.audits, community.requests to :"runtime_role";
grant insert, update on community.posts, community.settings, community.interactions to :"runtime_role";
grant insert, delete on community.oauth_states to :"runtime_role";
grant insert, update, delete on community.sessions, community.inbox, community.subscriptions,
  community.deliveries, community.photos, community.download_usage, community.rate_limits to :"runtime_role";
grant execute on function community.delete_content(text,text,uuid) to :"runtime_role";
grant execute on function community.grant_member_admin(text,uuid) to :"runtime_role";
grant execute on function community.rejoin_after_withdrawal(uuid) to :"runtime_role";
grant execute on function community.accept_staff_invite(text,text) to :"runtime_role";
grant execute on function community.activate_staff(text,text) to :"runtime_role";
grant insert on community.class_file_parts to :"runtime_role";
grant insert, delete on community.pending_class_files to :"runtime_role";
grant execute on function community.publish_class_file(text,uuid,uuid,text) to :"runtime_role";
commit;
