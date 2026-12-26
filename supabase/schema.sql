-- =============================================================================
-- Game tracker: one row per game (and one for settings). Each user only sees their own rows.
-- Paste into Supabase → SQL Editor → Run. Safe to re-run.
-- =============================================================================
create table if not exists public.gametracker_records (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         text not null check (char_length(id) between 1 and 100),
  data       jsonb not null check (pg_column_size(data) < 100000),
  primary key (user_id, id)
);

alter table public.gametracker_records enable row level security;

drop policy if exists "gametracker_records: own" on public.gametracker_records;
create policy "gametracker_records: own" on public.gametracker_records
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.gametracker_records to authenticated;
