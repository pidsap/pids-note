create table community.rate_limits (
  bucket text not null, period bigint not null, hits integer not null,
  primary key(bucket,period)
);
