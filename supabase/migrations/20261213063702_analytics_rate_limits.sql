-- Keep analytics throttles on the same service as the event sink.
-- Server-only, short rolling windows with a maximum of 60 timestamps per digest.
create schema if not exists ir_traffic;
revoke all on schema ir_traffic from public, anon, authenticated;
grant usage on schema ir_traffic to service_role;

create table if not exists ir_traffic.buckets (
  digest text primary key,
  hits timestamptz[] not null default '{}',
  expires_at timestamptz not null
);
alter table ir_traffic.buckets enable row level security;
revoke all on table ir_traffic.buckets from public, anon, authenticated;
grant select, insert, update, delete on ir_traffic.buckets to service_role;
create index if not exists ir_traffic_expiry on ir_traffic.buckets(expires_at);

create or replace function public.ir_check_analytics_limit(p_scope text, p_digest text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  capacity integer;
  span interval;
  moment timestamptz;
  recent timestamptz[];
  accepted boolean;
begin
  case p_scope
    when 'analytics-ip' then capacity := 60; span := interval '60 seconds';
    when 'analytics-visitor' then capacity := 30; span := interval '60 seconds';
    when 'analytics-dedupe' then capacity := 1; span := interval '2 seconds';
    else raise exception 'Invalid analytics scope';
  end case;
  if p_digest is null or p_digest !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid analytics digest';
  end if;

  -- A bounded sweep on new requests avoids a scheduled cleanup job.
  delete from ir_traffic.buckets b where b.digest in (
    select t.digest from ir_traffic.buckets t where t.expires_at < now()
    order by t.expires_at limit 32 for update skip locked
  );

  -- The upsert holds a per-digest row lock until this request commits.
  insert into ir_traffic.buckets as b (digest, expires_at)
  values (p_digest, clock_timestamp() + span)
  on conflict (digest) do update set expires_at = b.expires_at
  returning hits into recent;
  moment := clock_timestamp();
  recent := array(select stamp from unnest(recent) as stamp where stamp > moment - span order by stamp);
  accepted := cardinality(recent) < capacity;
  if accepted then
    recent := array_append(recent, moment);
    update ir_traffic.buckets set hits = recent, expires_at = moment + span where digest = p_digest;
  end if;
  return jsonb_build_object('allowed', accepted, 'remaining', capacity - cardinality(recent),
    'resetAt', ceil(extract(epoch from (recent[1] + span)) * 1000));
end;
$$;
revoke all on function public.ir_check_analytics_limit(text, text) from public, anon, authenticated;
grant execute on function public.ir_check_analytics_limit(text, text) to service_role;
