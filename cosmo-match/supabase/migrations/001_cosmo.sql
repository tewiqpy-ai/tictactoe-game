create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists cosmo_private;

create table if not exists cosmo_private.clock_key (
  slot boolean primary key default true check (slot),
  secret bytea not null
);
insert into cosmo_private.clock_key(secret) values (extensions.gen_random_bytes(32))
on conflict (slot) do nothing;

create table if not exists cosmo_private.entries (
  player uuid not null references auth.users(id) on delete cascade,
  id text not null,
  seq bigint generated always as identity,
  payload jsonb not null,
  primary key (player,id)
);
create index if not exists cosmo_player_sequence on cosmo_private.entries(player,seq);

create table if not exists cosmo_private.runs (
  player uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  step bigint not null check (step >= 0),
  updated bigint not null check (updated >= 0),
  payload jsonb not null,
  primary key (player,id)
);
alter table cosmo_private.clock_key enable row level security;
alter table cosmo_private.entries enable row level security;
alter table cosmo_private.runs enable row level security;
revoke all on schema cosmo_private from public, anon, authenticated;

create or replace function public.cosmo_clock()
returns jsonb language sql security definer set search_path = pg_catalog, cosmo_private
as $$
  with today as (select floor(extract(epoch from now()) / 86400)::bigint as day)
  select jsonb_build_object('day', today.day, 'proof',
    encode(extensions.hmac(convert_to(today.day::text, 'UTF8'), k.secret, 'sha256'), 'hex'))
  from today cross join cosmo_private.clock_key k;
$$;
revoke all on function public.cosmo_clock() from public;
grant execute on function public.cosmo_clock() to anon, authenticated;

create or replace function public.cosmo_exchange(events jsonb, snapshots jsonb, after_seq bigint default 0)
returns jsonb language plpgsql security definer set search_path = pg_catalog, cosmo_private
as $$
declare
  player_id uuid := auth.uid();
  today bigint := floor(extract(epoch from now())/86400)::bigint;
  e jsonb;
  r jsonb;
  event_day bigint;
  event_id text;
  trusted_proof text;
  rejected jsonb := '[]'::jsonb;
begin
  if player_id is null then raise exception 'authentication required'; end if;
  if jsonb_typeof(events) <> 'array' or jsonb_typeof(snapshots) <> 'array'
    or jsonb_array_length(events) > 250 or jsonb_array_length(snapshots) > 8 then
    raise exception 'invalid batch';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(player_id::text, 4103));

  for e in select value from jsonb_array_elements(events) loop
    event_id := e->>'id';
    if event_id is null or length(event_id)>100 then continue; end if;
    if octet_length(e::text)>8192 or coalesce(e->>'day','') !~ '^[0-9]{1,6}$'
      or coalesce(e->>'kind','') not in ('win','spend','buy','visit','quest','equip','settings') then
      rejected := rejected || jsonb_build_array(event_id);
      continue;
    end if;
    event_day := (e->>'day')::bigint;
    if event_day>today then
      rejected := rejected || jsonb_build_array(event_id);
      continue;
    end if;
    if e->>'kind'='visit' then
      select encode(extensions.hmac(convert_to(event_day::text,'UTF8'), secret,'sha256'),'hex')
        into trusted_proof from cosmo_private.clock_key;
      if coalesce(e->>'proof','') <> trusted_proof or e->>'trustedDay' is distinct from event_day::text
        or event_id <> 'visit:' || event_day::text then
        rejected := rejected || jsonb_build_array(event_id);
        continue;
      end if;
    elsif e->>'kind'='win' then
      if event_id !~ '^win:[0-9a-f-]{36}$' or coalesce(e->>'level','') !~ '^[0-9]{1,4}$'
        or (e->>'level')::integer not between 1 and 1000 or jsonb_typeof(e->'result') is distinct from 'object' then
        rejected := rejected || jsonb_build_array(event_id);
        continue;
      end if;
    end if;
    insert into cosmo_private.entries(player,id,payload) values(player_id,event_id,e - 'seq')
      on conflict (player,id) do nothing;
  end loop;

  for r in select value from jsonb_array_elements(snapshots) loop
    if octet_length(r::text)>32768 or coalesce(r->>'id','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      or coalesce(r->>'step','') !~ '^[0-9]{1,10}$' or coalesce(r->>'updated','') !~ '^[0-9]{1,15}$'
      or coalesce(r->>'level','') !~ '^[0-9]{1,4}$' or (r->>'level')::integer not between 1 and 1000
      or jsonb_typeof(r->'board') is distinct from 'object' then continue;
    end if;
    insert into cosmo_private.runs as old(player,id,step,updated,payload)
      values(player_id,(r->>'id')::uuid,(r->>'step')::bigint,(r->>'updated')::bigint,r)
      on conflict (player,id) do update set step=excluded.step,updated=excluded.updated,payload=excluded.payload
      where (excluded.step,excluded.updated)>(old.step,old.updated);
  end loop;
  return jsonb_build_object(
    'events', coalesce((
      select jsonb_agg(q.payload || jsonb_build_object('seq',q.seq) order by q.seq)
      from (select payload,seq from cosmo_private.entries where player=player_id and seq>greatest(0,after_seq) order by seq limit 500) q
    ),'[]'::jsonb),
    'snapshots', coalesce((
      select jsonb_agg(q.payload order by q.updated desc)
      from (select payload,updated from cosmo_private.runs where player=player_id order by updated desc limit 20) q
    ),'[]'::jsonb),
    'rejected', rejected
  );
end;
$$;
revoke all on function public.cosmo_exchange(jsonb,jsonb,bigint) from public;
grant execute on function public.cosmo_exchange(jsonb,jsonb,bigint) to authenticated;
