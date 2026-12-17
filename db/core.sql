-- New installations only. Run in order specified in README.
create extension if not exists pgcrypto with schema extensions;
create table public.family_members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
alter table public.family_members enable row level security;
create policy family_read_members on public.family_members for select to authenticated using(user_id=(select auth.uid()));
create function public.is_family() returns boolean language sql stable security invoker set search_path='' as $$
select exists (select from public.family_members where user_id=(select auth.uid()))
$$;
create table public.settings(key text primary key,value text not null);
alter table public.settings enable row level security;
create policy family_settings on public.settings for select to authenticated using(key='child_name' and (select public.is_family()));
grant select,insert,update on public.settings to service_role;
grant select on public.family_members to service_role;
