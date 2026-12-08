-- Khojbin 002: tiered plans, change tracking, history, folders, alerts, teams, Content Studio.
-- Run after 001_init.sql. Safe to run twice.

-- ---------- Plans: free / starter / growth / business ----------
alter table public.profiles drop constraint if exists profiles_plan_check;
update public.profiles set plan = 'growth' where plan = 'pro';
alter table public.profiles add constraint profiles_plan_check check (plan in ('free', 'starter', 'growth', 'business'));

alter table public.payments add column if not exists plan text;
alter table public.payments add column if not exists period text;

-- ---------- Change tracking: every fresh fetch is kept as a snapshot ----------
alter table public.search_cache add column if not exists diff jsonb;

create table if not exists public.search_snapshots (
  id bigserial primary key,
  key text not null,
  data jsonb not null,
  data_type text not null,
  created_at timestamptz not null default now()
);
alter table public.search_snapshots enable row level security;
create index if not exists search_snapshots_key on public.search_snapshots (key, created_at desc);

-- Monthly counters share the usage table; the day column holds the first day of the month.
create or replace function public.use_monthly(p_subject text, p_limit int)
returns int language plpgsql security definer set search_path = public as $$
declare c int; d date := date_trunc('month', now() at time zone 'Asia/Kolkata')::date;
begin
  insert into public.usage (subject, day, count) values (p_subject, d, 0) on conflict (subject, day) do nothing;
  update public.usage set count = count + 1 where subject = p_subject and day = d and count < p_limit returning count into c;
  return coalesce(c, -1);
end $$;
revoke all on function public.use_monthly(text, int) from public, anon, authenticated;

-- ---------- Search history (signed-in users) ----------
create table if not exists public.search_history (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  keyword text not null,
  region text not null,
  lang text not null,
  source text not null,
  data_type text not null,
  idea_count int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.search_history enable row level security;
create index if not exists search_history_user on public.search_history (user_id, created_at desc);
drop policy if exists "own history select" on public.search_history;
drop policy if exists "own history delete" on public.search_history;
create policy "own history select" on public.search_history for select using (auth.uid() = user_id);
create policy "own history delete" on public.search_history for delete using (auth.uid() = user_id);

-- ---------- Teams ----------
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.teams enable row level security;

create table if not exists public.team_members (
  id bigserial primary key,
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('owner', 'member')),
  status text not null default 'invited' check (status in ('invited', 'active')),
  created_at timestamptz not null default now(),
  unique (team_id, email)
);
alter table public.team_members enable row level security;
create index if not exists team_members_user on public.team_members (user_id);

-- Security-definer helper so policies can check membership without recursive RLS.
create or replace function public.is_team_member(p_team uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team_members where team_id = p_team and user_id = auth.uid() and status = 'active');
$$;

drop policy if exists "members read team" on public.teams;
create policy "members read team" on public.teams for select using (owner_id = auth.uid() or public.is_team_member(id));
drop policy if exists "members read members" on public.team_members;
create policy "members read members" on public.team_members for select using (public.is_team_member(team_id));

-- ---------- Folders and projects ----------
create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
alter table public.folders enable row level security;
drop policy if exists "own folders all" on public.folders;
create policy "own folders all" on public.folders for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table public.projects add column if not exists folder_id uuid references public.folders (id) on delete set null;
alter table public.projects add column if not exists team_id uuid references public.teams (id) on delete set null;
alter table public.projects add column if not exists hidden jsonb;
alter table public.projects add column if not exists fetched_at timestamptz;
alter table public.projects add column if not exists updated_at timestamptz not null default now();

drop policy if exists "own projects select" on public.projects;
drop policy if exists "own projects insert" on public.projects;
drop policy if exists "own projects update" on public.projects;
drop policy if exists "own projects delete" on public.projects;
create policy "own projects select" on public.projects for select
  using (auth.uid() = user_id or (team_id is not null and public.is_team_member(team_id)));
create policy "own projects insert" on public.projects for insert
  with check (auth.uid() = user_id and (team_id is null or public.is_team_member(team_id)));
create policy "own projects update" on public.projects for update
  using (auth.uid() = user_id or (team_id is not null and public.is_team_member(team_id)))
  with check (team_id is null or public.is_team_member(team_id));
create policy "own projects delete" on public.projects for delete using (auth.uid() = user_id);

-- ---------- Listening alerts ----------
create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  keyword text not null,
  region text not null,
  lang text not null,
  source text not null,
  baseline jsonb,            -- list of queries seen at the last check
  last_new jsonb,            -- queries that were new at the last check
  last_run_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  unique (user_id, keyword, region, lang, source)
);
alter table public.alerts enable row level security;
drop policy if exists "own alerts select" on public.alerts;
drop policy if exists "own alerts delete" on public.alerts;
create policy "own alerts select" on public.alerts for select using (auth.uid() = user_id);
create policy "own alerts delete" on public.alerts for delete using (auth.uid() = user_id);

-- ---------- Content Studio drafts ----------
create table if not exists public.drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  question text not null,
  format text not null,
  title text not null,
  meta_description text,
  body_md text not null,
  published_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.drafts enable row level security;
create index if not exists drafts_user on public.drafts (user_id, updated_at desc);
drop policy if exists "own drafts all" on public.drafts;
create policy "own drafts all" on public.drafts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
