create table public.school_v2_plans (
 week_start date primary key, week_number integer not null, source_url text not null, source_revision text, imported_at timestamptz not null default now(), comments text[] not null default '{}', check (extract(dow from week_start)=0)
);
create table public.school_v2_items (
 id text primary key, week_start date not null references public.school_v2_plans(week_start), subject text not null, kind text not null check(kind in ('lesson','homework','assessment','material')), title text not null, summary text not null default '', meta text not null default '', notes text not null, assigned_date date, work_dates date[] not null default '{}', due_date date, assessment_date date, platform text, pages text, review_required boolean not null default false, manual_override boolean not null default false, active boolean not null default true
);
create index school_v2_items_subject_week on public.school_v2_items(subject,week_start);
create table public.school_v2_progress (
 user_id uuid not null references auth.users(id), item_key text not null, completed boolean not null default false, updated_at timestamptz not null default now(), primary key(user_id,item_key)
);
alter table public.school_v2_plans enable row level security;
alter table public.school_v2_items enable row level security;
alter table public.school_v2_progress enable row level security;
revoke all on public.school_v2_plans,public.school_v2_items,public.school_v2_progress from anon,authenticated;
grant select on public.school_v2_plans,public.school_v2_items to authenticated;
grant select,insert,update on public.school_v2_progress to authenticated;
grant all on public.school_v2_plans,public.school_v2_items,public.school_v2_progress to service_role;
create policy school_v2_plans_read on public.school_v2_plans for select to authenticated using ((select public.is_family()));
create policy school_v2_items_read on public.school_v2_items for select to authenticated using ((select public.is_family()));
create policy school_v2_progress_read on public.school_v2_progress for select to authenticated using (user_id=(select auth.uid()) and (select public.is_family()));
create policy school_v2_progress_insert on public.school_v2_progress for insert to authenticated with check (user_id=(select auth.uid()) and (select public.is_family()));
create policy school_v2_progress_update on public.school_v2_progress for update to authenticated using (user_id=(select auth.uid()) and (select public.is_family())) with check (user_id=(select auth.uid()) and (select public.is_family()));