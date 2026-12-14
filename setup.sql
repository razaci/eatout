-- Run once in a new Supabase project before enabling the account controls.
create table public.diaries (
  owner uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1,
  payload jsonb not null
);
alter table public.diaries enable row level security;
revoke all on public.diaries from anon, authenticated;
grant select, insert, update on public.diaries to authenticated;
create policy own_diary on public.diaries for all to authenticated
using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
