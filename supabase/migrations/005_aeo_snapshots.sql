-- Daily record of Google's AI answer (AI Overview) for a keyword in India.
-- One row per keyword, place and day; written only by the server (service role).
create table if not exists public.aeo_snapshots (
  id bigint generated always as identity primary key,
  q text not null check (char_length(q) between 2 and 200),
  geo text not null default 'IN',
  day date not null default (now() at time zone 'Asia/Kolkata')::date,
  has_answer boolean not null,
  answer jsonb not null default '[]'::jsonb,      -- short text blocks of the AI answer
  mentions text[] not null default '{}',          -- products and brands the answer highlights
  citations jsonb not null default '[]'::jsonb,   -- [{title, url, source}]
  created_at timestamptz not null default now(),
  unique (q, geo, day)
);
create index if not exists aeo_snapshots_q_geo_day on public.aeo_snapshots (q, geo, day desc);

alter table public.aeo_snapshots enable row level security;
-- No policies: only the service role (server) can read or write.
revoke all on public.aeo_snapshots from anon, authenticated;
