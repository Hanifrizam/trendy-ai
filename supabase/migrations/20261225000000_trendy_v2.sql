-- Trendy AI v2. Semua tabel hanya bisa diakses oleh Edge Function (service_role).
-- Browser tidak pernah membaca tabel secara langsung.

create table public.sessions (
  id          uuid primary key default gen_random_uuid(),
  token_hash  text not null unique,
  profile     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create table public.generations (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null references public.sessions(id) on delete cascade,
  tool        text not null,
  title       text not null,
  input       jsonb not null default '{}'::jsonb,
  output      jsonb not null,
  sources     jsonb not null default '[]'::jsonb,
  model       text not null,
  chat        jsonb not null default '[]'::jsonb,
  created_at  timestamptz not null default now()
);
create index generations_session_idx on public.generations (session_id, created_at desc);

create table public.usage_events (
  id          bigint generated always as identity primary key,
  session_id  uuid references public.sessions(id) on delete set null,
  ip_hash     text not null,
  kind        text not null,
  created_at  timestamptz not null default now()
);
create index usage_events_created_idx on public.usage_events (created_at);
create index usage_events_session_idx on public.usage_events (session_id);

create table public.cache (
  key         text primary key,
  value       jsonb not null,
  expires_at  timestamptz not null
);

alter table public.sessions     enable row level security;
alter table public.generations  enable row level security;
alter table public.usage_events enable row level security;
alter table public.cache        enable row level security;

revoke all on public.sessions, public.generations, public.usage_events, public.cache from anon, authenticated;
grant select, insert, update, delete on public.sessions, public.generations, public.usage_events, public.cache to service_role;

-- Memeriksa sekaligus mencatat pemakaian. Mengembalikan 'ok' atau nama batas yang terlampaui.
create function public.consume_quota(
  p_kind text, p_session uuid, p_ip text,
  p_max_session int, p_max_ip int, p_max_global int
) returns text
language plpgsql security invoker set search_path = ''
as $$
declare since timestamptz := now() - interval '24 hours';
begin
  perform pg_advisory_xact_lock(hashtext('trendy_quota_' || p_kind));
  delete from public.usage_events where created_at < now() - interval '7 days';
  if (select count(*) from public.usage_events where kind = p_kind and created_at > since) >= p_max_global then return 'global'; end if;
  if (select count(*) from public.usage_events where kind = p_kind and created_at > since and ip_hash = p_ip) >= p_max_ip then return 'ip'; end if;
  if p_session is not null and
     (select count(*) from public.usage_events where kind = p_kind and created_at > since and session_id = p_session) >= p_max_session then return 'session'; end if;
  insert into public.usage_events (session_id, ip_hash, kind) values (p_session, p_ip, p_kind);
  return 'ok';
end $$;

revoke all on function public.consume_quota(text, uuid, text, int, int, int) from public, anon, authenticated;
grant execute on function public.consume_quota(text, uuid, text, int, int, int) to service_role;
