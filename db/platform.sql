-- Forward migration for existing installations, also used by the clean bootstrap.
set local lock_timeout = '4s';

alter policy family_read_members on public.family_members using (user_id = (select auth.uid()));
create or replace function public.is_family() returns boolean
language sql stable security invoker set search_path = '' as $$
 select exists (select 1 from public.family_members where user_id = (select auth.uid()))
$$;
revoke execute on function public.is_family() from public,anon;
grant execute on function public.is_family() to authenticated,service_role;
revoke all on public.family_members,public.reading_books,public.settings from anon,authenticated;
grant select on public.family_members,public.settings to authenticated;
grant select,insert,update,delete on public.reading_books to authenticated;
drop policy family_settings on public.settings;
create policy family_name on public.settings for select to authenticated
 using (key='child_name' and (select public.is_family()));
drop policy reading_family_books on public.reading_books;
create policy library_read on public.reading_books for select to authenticated using ((select public.is_family()));
create policy library_add on public.reading_books for insert to authenticated with check ((select public.is_family()));
create policy library_update on public.reading_books for update to authenticated using ((select public.is_family())) with check ((select public.is_family()));
create policy library_remove on public.reading_books for delete to authenticated using (completed_at is null and (select public.is_family()));
alter policy reading_family_covers on storage.objects using (bucket_id='book-covers' and (select public.is_family())) with check (bucket_id='book-covers' and (select public.is_family()));
create unique index reading_books_isbn on public.reading_books (isbn) where isbn is not null;
create unique index quest_one_open on public.quest_progress ((true)) where status in ('in_progress','awaiting_review');
grant delete on public.quest_progress to service_role;
create index school_items_by_week on public.school_v2_items(week_start);
drop index public.school_v2_items_subject_week;

-- One consistent RLS-protected snapshot, including assignments due outside their source week.
create function public.school_snapshot(p_offset int default 0) returns jsonb
language sql stable security invoker set search_path='' as $$
 with clock as (select (now() at time zone 'Asia/Riyadh')::date as today),
 calendar as (select today - extract(dow from today)::int as sunday from clock),
 focus as (select sunday + case when exists (select from public.school_v2_plans where week_start=sunday+7) then 7 else 0 end + 7*least(0,greatest(-520,p_offset)) as first_day from calendar),
 items as (
 select i.* from public.school_v2_items i cross join focus f
 where i.active and (
  (i.kind='lesson' and i.week_start in (f.first_day-7,f.first_day))
  or (i.kind='material' and i.week_start=f.first_day)
  or (i.kind='homework' and coalesce(i.due_date,i.week_start) between f.first_day and f.first_day+6)
  or (i.kind='assessment' and coalesce(i.assessment_date,i.week_start) between f.first_day and f.first_day+6)
 )),
 keys as (
 select (case kind when 'lesson' then case when week_start=first_day then 'prepare' else 'review' end else kind end)||':'||id as key from items cross join focus
 )
 select jsonb_build_object(
 'userId',auth.uid(),'start',first_day,
 'earlier',exists(select from public.school_v2_plans where week_start<first_day),
 'plans',coalesce((select jsonb_agg(jsonb_build_object('week_start',week_start,'week_number',week_number,'source_url',source_url,'comments',comments)) from public.school_v2_plans where week_start in (first_day,first_day-7)),'[]'),
 'items',coalesce((select jsonb_agg(to_jsonb(i)-'manual_override'-'active' order by i.week_start,i.id) from items i),'[]'),
 'completed',coalesce((select jsonb_agg(item_key) from public.school_v2_progress where user_id=(select auth.uid()) and completed and (item_key in (select key from keys) or item_key like 'session:'||to_char(first_day,'YYYY-MM-DD')||':%')),'[]')
 ) from focus where public.is_family()
$$;
revoke all on function public.school_snapshot(int) from public,anon;
grant execute on function public.school_snapshot(int) to authenticated;

-- Only the server submits a digest. Serialize attempts across serverless workers.
create function public.check_login_pin(candidate text) returns text
language plpgsql security invoker set search_path='' as $$
declare stored text; failures int; until_time timestamptz;
begin
 select value into stored from public.settings where key='login_pin_hash' for update;
 if nullif(stored,'') is null then return 'disabled'; end if;
 select nullif(value,'')::timestamptz into until_time from public.settings where key='login_locked_until';
 if until_time > clock_timestamp() then return 'locked'; end if;
 if candidate ~ '^[0-9a-f]{64}$' and (case when length(stored)=64 then candidate=stored else extensions.crypt(candidate,stored)=stored end) then
  update public.settings set value=case when key='login_fail_count' then '0' else '' end where key in ('login_fail_count','login_locked_until');
  return 'ok';
 end if;
 select coalesce((select value::int from public.settings where key='login_fail_count'),0)+1 into failures;
 insert into public.settings(key,value) values('login_fail_count',case when failures>=5 then '0' else failures::text end)
 on conflict(key) do update set value=excluded.value;
 if failures>=5 then
  insert into public.settings(key,value) values('login_locked_until',(clock_timestamp()+interval '15 minutes')::text)
  on conflict(key) do update set value=excluded.value;
  return 'locked';
 end if;
 return 'wrong';
end $$;
revoke all on function public.check_login_pin(text) from public,anon,authenticated;
grant execute on function public.check_login_pin(text) to service_role;
