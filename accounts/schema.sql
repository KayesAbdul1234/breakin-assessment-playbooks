-- BreakIn accounts: database schema and security rules (Supabase / Postgres).
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste all of this -> Run.
-- Safe to re-run: every statement checks before it creates or replaces.
--
-- The rule everything rests on: a signed-in student can only ever see or change their OWN rows.
-- That is enforced here, in the database (row-level security), not by the web page. The page holds
-- only the public key, which can do nothing these rules don't allow. Signed-out visitors get nothing.
-- accounts/check_security.py proves it with two test accounts; run it after any change to this file.

-- ---------------------------------------------------------------------------------------------
-- Profiles: one per account, created automatically at sign-up. Only an optional first name.
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  first_name  text check (first_name is null or char_length(first_name) between 1 and 40),
  imported_at timestamptz,                       -- when this browser's old device history was copied in
  created_at  timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------------------------
-- Attempts: every finished test or game, with the full report it was drawn from. Never edited
-- after saving (no update permission), so a saved report always shows what the student saw.
create table if not exists public.attempts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  test        text not null check (test in (
                'numerical', 'sjt', 'mock',
                'direction', 'balloon', 'tiles', 'order', 'tickets', 'expressions', 'security',
                'balance', 'patterns', 'team', 'predict', 'energy', 'analysis', 'token')),
  mode        text not null check (mode ~ '^[a-z]{2,12}$'),
  level       text check (level is null or level in ('moderate', 'hard')),
  score       numeric(5, 2) check (score is null or score between 0 and 100),   -- percentage
  score_text  text check (score_text is null or char_length(score_text) <= 40), -- "12 of 16", "75%"
  report      jsonb not null default '{}'::jsonb check (pg_column_size(report) <= 200000),
  client_id   text not null check (char_length(client_id) between 8 and 64),   -- made in the browser; a retried save can't duplicate
  taken_at    timestamptz not null default now()
                check (taken_at > '2026-11-01' and taken_at < now() + interval '1 day'),
  created_at  timestamptz not null default now(),
  unique (user_id, client_id)
);
create index if not exists attempts_user_taken on public.attempts (user_id, taken_at desc);

-- ---------------------------------------------------------------------------------------------
-- Mistakes: the "Your mistakes" list for the online tests (up to 60 per test on the page).
create table if not exists public.mistakes (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  test        text not null check (test in ('numerical', 'sjt')),
  item_id     text not null check (char_length(item_id) between 1 and 80),
  data        jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 20000),
  tries       integer not null default 0 check (tries between 0 and 1000),
  updated_at  timestamptz not null default now(),
  primary key (user_id, test, item_id)
);

-- ---------------------------------------------------------------------------------------------
-- Game progress: the Arctic Shores page's saved progress, mock and report-planner state.
create table if not exists public.game_progress (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data        jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 100000),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------------
-- Caps, so a tampered page can't flood the database: 5,000 attempts and 300 mistakes per account.
create or replace function public.enforce_row_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n integer; cap integer := tg_argv[0]::integer;
begin
  execute format('select count(*) from public.%I where user_id = $1', tg_table_name) into n using new.user_id;
  if n >= cap then raise exception 'BreakIn: limit of % rows reached for %', cap, tg_table_name; end if;
  return new;
end; $$;
drop trigger if exists attempts_cap on public.attempts;
create trigger attempts_cap before insert on public.attempts for each row execute function public.enforce_row_cap('5000');
drop trigger if exists mistakes_cap on public.mistakes;
create trigger mistakes_cap before insert on public.mistakes for each row execute function public.enforce_row_cap('300');

-- ---------------------------------------------------------------------------------------------
-- Row-level security: on for every table. Each policy says "only your own rows".
alter table public.profiles      enable row level security;
alter table public.attempts      enable row level security;
alter table public.mistakes      enable row level security;
alter table public.game_progress enable row level security;

drop policy if exists "own profile: read"   on public.profiles;
drop policy if exists "own profile: update" on public.profiles;
create policy "own profile: read"   on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "own profile: update" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "own attempts: read"   on public.attempts;
drop policy if exists "own attempts: add"    on public.attempts;
drop policy if exists "own attempts: delete" on public.attempts;
create policy "own attempts: read"   on public.attempts for select to authenticated using ((select auth.uid()) = user_id);
create policy "own attempts: add"    on public.attempts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own attempts: delete" on public.attempts for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "own mistakes: all" on public.mistakes;
create policy "own mistakes: all" on public.mistakes for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "own game progress: all" on public.game_progress;
create policy "own game progress: all" on public.game_progress for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Table permissions, on top of the policies: signed-out visitors get nothing at all, and signed-in
-- students get only what the page needs (attempts can't be edited; profiles only the name).
revoke all on public.profiles, public.attempts, public.mistakes, public.game_progress from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (first_name, imported_at) on public.profiles to authenticated;
grant select, insert, delete on public.attempts to authenticated;
grant select, insert, update, delete on public.mistakes to authenticated;
grant select, insert, update, delete on public.game_progress to authenticated;

-- ---------------------------------------------------------------------------------------------
-- "Delete my account": removes the signed-in student's account; every table above cascades.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end; $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- The helper functions are for the database only, never callable from the page.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.enforce_row_cap() from public, anon, authenticated;
