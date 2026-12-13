-- Self-service author registration.
--
-- An authenticated user may insert their own user_id into public.authors (and
-- only their own). This lets the author sign-up flow in Libris register a new
-- author without an administrator. Run this once in the Neon SQL Editor.

-- 1. Make sure RLS is on for public.authors.
alter table public.authors enable row level security;

-- 2. Replace any older authors_insert policy with the self-register one.
drop policy if exists "authors_insert" on public.authors;
create policy "authors_insert" on public.authors
  for insert to authenticated
  with check (user_id = auth.user_id()::text);

-- 3. Allow the authenticated role to insert into public.authors.
grant insert on table public.authors to authenticated;

-- 4. Make sure authenticated can still read their own author row.
drop policy if exists "authors_select" on public.authors;
create policy "authors_select" on public.authors
  for select to authenticated
  using (user_id = auth.user_id()::text);
grant select on table public.authors to authenticated;
