-- Existing production only, after switching traffic to the new deployment.
set local lock_timeout = '5s';
create schema school_history;
revoke all on schema school_history from public,anon,authenticated,service_role;
create table school_history.archive (source text primary key, records jsonb not null);
alter table school_history.archive enable row level security;
lock table public.weeks, public.timetables,public.periods,public.entries,public.events,
 public.uploads,public.progress,public.settings in share row exclusive mode;
do $$
declare t text; expected bigint; copied bigint;
begin
 if (select count(*) from reset_checkpoint.backup)<>28 then raise exception 'Missing checkpoint';end if;
 if exists(select from school_ingest.submissions) then raise exception 'Pending school imports'; end if;
 foreach t in array array['weeks','timetables','periods','entries','events','progress','uploads'] loop
  execute format('insert into school_history.archive select %L, coalesce(jsonb_agg(to_jsonb(b)),''[]''::jsonb) from public.%I b',t,t);
  execute format('select count(*) from public.%I',t) into expected;
  select jsonb_array_length(records) into copied from school_history.archive where source=t;
  if copied<>expected then raise exception 'School history copy failed for %',t; end if;
 end loop;
end $$;
with moved as (delete from public.settings where key like 'school\_%' escape '\' returning key,value)
 insert into school_history.archive select 'source_settings',coalesce(jsonb_agg(to_jsonb(moved)),'[]'::jsonb) from moved;
drop policy family_documents on storage.objects;
drop function public.replace_week(jsonb,jsonb),public.replace_timetable(jsonb,jsonb);
drop table public.entries,public.events,public.uploads,public.progress,public.weeks,public.periods,public.timetables;
drop function school_ingest.stage_v1;
drop table school_ingest.submissions,school_ingest.profiles;
drop schema school_ingest;
drop table public.day_items,public.activity_skips,public.activities,public.categories,public.push_subscriptions;
delete from public.settings where key in ('day_home_time','day_weekend_wake','day_bed_time','parent_pin','parent_pin_enabled');
alter policy family_name on public.settings using (key='child_name' and (select public.is_family()));
drop function public.explore_family_catalog(),public.explore_family_save_decision(uuid,jsonb),
 public.explore_family_import_favorite(uuid),public.explore_catalog(),public.explore_save_decision(uuid,jsonb),
 public.explore_research_request(boolean),public.explore_store_verified(jsonb,boolean),
 public.explore_family_set_home(double precision,double precision),public.explore_family_claim_live_budget(text);
drop table explore.family_decisions,explore.research_request,explore.family_settings,
 explore.research_runs,explore.activities,explore.providers,explore.live_request_budget;
drop function explore.preserve_identity,explore.family_catalog,explore.family_save_decision,
 explore.family_import_favorite,explore.family_set_home,explore.family_claim_live_budget;
drop schema explore;
drop role explore_researcher;
update public.settings set value=extensions.crypt(value,extensions.gen_salt('bf',11))
 where key='login_pin_hash' and value ~ '^[0-9a-f]{64}$';
