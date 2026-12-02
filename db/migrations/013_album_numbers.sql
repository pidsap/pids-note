alter table community.posts add column album_number bigint;
create sequence community.album_number_seq owned by community.posts.album_number;

with existing as (
  select id, row_number() over (order by created_at, id) as number
  from community.posts where kind = 'album'
)
update community.posts p set album_number = existing.number from existing where p.id = existing.id;

select setval('community.album_number_seq', coalesce(max(album_number), 0) + 1, false) from community.posts;
create unique index posts_album_number on community.posts(album_number) where album_number is not null;

create function community.assign_album_number() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if tg_op = 'INSERT' and new.kind = 'album' then
    new.album_number := nextval('community.album_number_seq');
  elsif tg_op = 'UPDATE' then
    new.album_number := old.album_number;
  end if;
  return new;
end
$$;
revoke all on function community.assign_album_number() from public;
create trigger album_number before insert or update of album_number on community.posts
for each row execute function community.assign_album_number();

alter table community.posts add constraint posts_album_number_kind
  check ((kind = 'album') = (album_number is not null));
