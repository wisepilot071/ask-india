-- Khojbin database schema. Run once in Supabase > SQL editor (or `supabase db push`).

-- Profiles: one row per signed-in user, holds the plan.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  plan_until timestamptz,
  is_student boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select using (auth.uid() = id);

-- Create a profile automatically on sign-up; mark Indian academic emails as students.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, is_student)
  values (new.id, new.email, coalesce(new.email, '') ~* '\.(ac|edu)\.in$')
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Shared cache of search results (server only, via service role).
create table if not exists public.search_cache (
  key text primary key,
  keyword text not null,
  region text not null,
  lang text not null,
  source text not null,
  data jsonb not null,
  data_type text not null,
  created_at timestamptz not null default now()
);
alter table public.search_cache enable row level security;
create index if not exists search_cache_created on public.search_cache (created_at);

-- Daily usage counters per user or anonymous visitor (server only).
create table if not exists public.usage (
  subject text not null,
  day date not null,
  count int not null default 0,
  primary key (subject, day)
);
alter table public.usage enable row level security;

-- Atomically use one search if under the limit. Returns the new count, or -1 when over the limit.
create or replace function public.use_search(p_subject text, p_limit int)
returns int language plpgsql security definer set search_path = public as $$
declare c int;
begin
  insert into public.usage (subject, day, count) values (p_subject, (now() at time zone 'Asia/Kolkata')::date, 0)
  on conflict (subject, day) do nothing;
  update public.usage set count = count + 1
   where subject = p_subject and day = (now() at time zone 'Asia/Kolkata')::date and count < p_limit
   returning count into c;
  return coalesce(c, -1);
end $$;
revoke all on function public.use_search(text, int) from public, anon, authenticated;

-- Saved projects: each user sees only their own.
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  keyword text not null,
  region text not null,
  lang text not null,
  source text not null,
  data jsonb not null,
  data_type text not null,
  insights jsonb,
  created_at timestamptz not null default now()
);
alter table public.projects enable row level security;
create index if not exists projects_user on public.projects (user_id, created_at desc);
drop policy if exists "own projects select" on public.projects;
drop policy if exists "own projects insert" on public.projects;
drop policy if exists "own projects update" on public.projects;
drop policy if exists "own projects delete" on public.projects;
create policy "own projects select" on public.projects for select using (auth.uid() = user_id);
create policy "own projects insert" on public.projects for insert with check (auth.uid() = user_id);
create policy "own projects update" on public.projects for update using (auth.uid() = user_id);
create policy "own projects delete" on public.projects for delete using (auth.uid() = user_id);

-- Payments (server only).
create table if not exists public.payments (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  order_id text unique not null,
  payment_id text,
  amount_paise int not null,
  status text not null default 'created',
  created_at timestamptz not null default now()
);
alter table public.payments enable row level security;
drop policy if exists "read own payments" on public.payments;
create policy "read own payments" on public.payments for select using (auth.uid() = user_id);
