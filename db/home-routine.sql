-- One daily template and one day's checks per family account. No activity log.
create table public.home_routine (
  user_id uuid primary key references public.family_members(user_id) on delete cascade,
  revision integer not null check (revision > 0),
  items jsonb not null check (jsonb_typeof(items)='array' and pg_column_size(items) <= 65536),
  day date not null,
  done text[] not null default '{}' check (cardinality(done)<=1440)
);
alter table public.home_routine enable row level security;
revoke all on public.home_routine from public, anon, authenticated;
grant select, insert, update on public.home_routine to authenticated;
create policy own_routine on public.home_routine for all to authenticated
  using (user_id=(select auth.uid()) and (select public.is_family()))
  with check (user_id=(select auth.uid()) and (select public.is_family()));
