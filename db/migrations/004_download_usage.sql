create table community.download_usage (
  day date not null default current_date, scope text not null, bytes bigint not null,
  primary key(day,scope)
);
