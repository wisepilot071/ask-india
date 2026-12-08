-- Ask India 003: student research workspace (projects, questions, saved sources, evidence, notes).
-- Additive only. Run after 002_workspace.sql. Safe to run twice.
-- Every table is reachable only through project membership (owner / editor / viewer), enforced by row level security.

create table if not exists public.research_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  question text check (char_length(question) <= 600),
  method text not null default 'literature_review' check (method in ('literature_review', 'market_research', 'case_study')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists research_projects_owner on public.research_projects (owner_id, updated_at desc);

create table if not exists public.research_members (
  project_id uuid not null references public.research_projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  added_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index if not exists research_members_user on public.research_members (user_id);

-- Membership helpers. Security definer so policies do not recurse through RLS.
create or replace function public.research_role(p_project uuid)
returns text language sql stable security definer set search_path = public as $$
  select role from public.research_members where project_id = p_project and user_id = auth.uid();
$$;
create or replace function public.can_read_research(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.research_role(p_project) is not null;
$$;
create or replace function public.can_edit_research(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.research_role(p_project) in ('owner', 'editor'), false);
$$;
revoke all on function public.research_role(uuid) from public, anon;
revoke all on function public.can_read_research(uuid) from public, anon;
revoke all on function public.can_edit_research(uuid) from public, anon;
grant execute on function public.research_role(uuid) to authenticated;
grant execute on function public.can_read_research(uuid) to authenticated;
grant execute on function public.can_edit_research(uuid) to authenticated;

-- The creator becomes owner in the same transaction as the insert.
create or replace function public.research_add_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.research_members (project_id, user_id, role) values (new.id, new.owner_id, 'owner')
  on conflict (project_id, user_id) do nothing;
  return new;
end $$;
drop trigger if exists research_projects_owner on public.research_projects;
create trigger research_projects_owner after insert on public.research_projects
  for each row execute function public.research_add_owner();

-- Research questions: approved questions and sub-questions, with where they came from.
create table if not exists public.research_questions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research_projects (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 400),
  -- e.g. { "kind": "suggestion", "seed": "toys", "sources": ["google"], "retrievedAt": "...", "locale": "India" } or { "kind": "student" }
  origin jsonb not null default '{"kind":"student"}'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists research_questions_project on public.research_questions (project_id, created_at);

-- Saved published sources. The full provider record is kept as it was retrieved.
create table if not exists public.research_sources (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research_projects (id) on delete cascade,
  source_key text not null,               -- Ask India source id, e.g. doi:10.1/x or openalex:W1
  doi text,
  title text not null,
  year int,
  access text not null check (access in ('open_copy_listed', 'abstract_only', 'metadata_only')),
  record jsonb not null,                  -- SourceRecord at the time it was saved
  screening text not null default 'undecided' check (screening in ('undecided', 'included', 'excluded', 'deferred')),
  screening_reason text check (char_length(screening_reason) <= 400),
  saved_by uuid references auth.users (id) on delete set null,
  saved_at timestamptz not null default now(),
  unique (project_id, source_key)
);
create index if not exists research_sources_project on public.research_sources (project_id, saved_at desc);

-- Evidence: a student's claim tied to a source excerpt the student could actually read.
create table if not exists public.research_evidence (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research_projects (id) on delete cascade,
  source_id uuid not null references public.research_sources (id) on delete cascade,
  question_id uuid references public.research_questions (id) on delete set null,
  claim text not null check (char_length(claim) between 1 and 600),
  excerpt text check (char_length(excerpt) <= 2000),
  excerpt_from text not null check (excerpt_from in ('abstract', 'full_text', 'metadata', 'none')),
  kind text not null default 'quote' check (kind in ('quote', 'paraphrase', 'computed', 'observation')),
  relation text not null default 'supports' check (relation in ('supports', 'contradicts', 'qualifies', 'background')),
  locator text check (char_length(locator) <= 120),
  review text not null default 'draft' check (review in ('draft', 'approved')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists research_evidence_project on public.research_evidence (project_id, created_at);

create table if not exists public.research_notes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research_projects (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists research_notes_project on public.research_notes (project_id, created_at);

-- ---------- Row level security ----------
alter table public.research_projects enable row level security;
alter table public.research_members enable row level security;
alter table public.research_questions enable row level security;
alter table public.research_sources enable row level security;
alter table public.research_evidence enable row level security;
alter table public.research_notes enable row level security;

drop policy if exists "rp select" on public.research_projects;
drop policy if exists "rp insert" on public.research_projects;
drop policy if exists "rp update" on public.research_projects;
drop policy if exists "rp delete" on public.research_projects;
create policy "rp select" on public.research_projects for select using (owner_id = auth.uid() or public.can_read_research(id));
create policy "rp insert" on public.research_projects for insert with check (owner_id = auth.uid());
create policy "rp update" on public.research_projects for update using (public.can_edit_research(id)) with check (public.can_edit_research(id));
create policy "rp delete" on public.research_projects for delete using (owner_id = auth.uid());

-- Members: anyone in the project can see who else is in it; only the owner manages membership.
drop policy if exists "rm select" on public.research_members;
drop policy if exists "rm owner manage" on public.research_members;
create policy "rm select" on public.research_members for select using (public.can_read_research(project_id));
create policy "rm owner manage" on public.research_members for all
  using (public.research_role(project_id) = 'owner') with check (public.research_role(project_id) = 'owner' and role <> 'owner');

do $$
declare t text;
begin
  foreach t in array array['research_questions', 'research_sources', 'research_evidence', 'research_notes'] loop
    execute format('drop policy if exists "%1$s read" on public.%1$s', t);
    execute format('drop policy if exists "%1$s write" on public.%1$s', t);
    execute format('create policy "%1$s read" on public.%1$s for select using (public.can_read_research(project_id))', t);
    execute format('create policy "%1$s write" on public.%1$s for all using (public.can_edit_research(project_id)) with check (public.can_edit_research(project_id))', t);
  end loop;
end $$;

-- Evidence must point at a source in the same project.
create or replace function public.research_evidence_same_project()
returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from public.research_sources s where s.id = new.source_id and s.project_id = new.project_id) then
    raise exception 'source belongs to another project';
  end if;
  if new.question_id is not null and not exists (select 1 from public.research_questions q where q.id = new.question_id and q.project_id = new.project_id) then
    raise exception 'question belongs to another project';
  end if;
  return new;
end $$;
drop trigger if exists research_evidence_same_project on public.research_evidence;
create trigger research_evidence_same_project before insert or update on public.research_evidence
  for each row execute function public.research_evidence_same_project();

-- Touch the project when its contents change, so lists sort by real activity.
create or replace function public.research_touch()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.research_projects set updated_at = now() where id = coalesce(new.project_id, old.project_id);
  return coalesce(new, old);
end $$;
do $$
declare t text;
begin
  foreach t in array array['research_questions', 'research_sources', 'research_evidence', 'research_notes'] loop
    execute format('drop trigger if exists %1$s_touch on public.%1$s', t);
    execute format('create trigger %1$s_touch after insert or update or delete on public.%1$s for each row execute function public.research_touch()', t);
  end loop;
end $$;
