-- Additive upgrade after platform.sql. Keep the old snapshot callable.
set local lock_timeout='4s';
alter table public.reading_books add column revision bigint not null default 0;
create function public.advance_book_revision() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 new.revision := old.revision+1;
 return new;
end $$;
revoke all on function public.advance_book_revision() from public,anon,authenticated;
create trigger reading_revision before update on public.reading_books
for each row execute function public.advance_book_revision();

-- Read the same snapshot and only its relevant concurrency tokens in one statement.
create or replace function public.school_snapshot(p_offset int default 0) returns jsonb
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
 ), progress as (
 select item_key,updated_at,completed from public.school_v2_progress cross join focus
 where user_id=(select auth.uid()) and
 (item_key in (select key from keys) or item_key like 'session:'||to_char(first_day,'YYYY-MM-DD')||':%')
 )
 select jsonb_build_object(
 'userId',auth.uid(),'start',first_day,
 'earlier',exists(select from public.school_v2_plans where week_start<first_day),
 'plans',coalesce((select jsonb_agg(jsonb_build_object('week_start',week_start,'week_number',week_number,'source_url',source_url,'comments',comments)) from public.school_v2_plans where week_start in (first_day,first_day-7)),'[]'),
 'items',coalesce((select jsonb_agg(to_jsonb(i)-'manual_override'-'active' order by i.week_start,i.id) from items i),'[]'),
 'completed',coalesce((select jsonb_agg(item_key) from progress where completed),'[]'),
 'versions',coalesce((select jsonb_object_agg(item_key,updated_at) from progress),'{}')
 ) from focus where public.is_family()
$$;
revoke all on function public.school_snapshot(int) from public,anon;
grant execute on function public.school_snapshot(int) to authenticated;

-- Stable key order avoids lock inversion. Any conflict rolls back the entire group.
create function public.save_school_progress(p_user uuid,p_changes jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 change record;
 stamp timestamptz;
 result jsonb := '{}';
begin
 if auth.uid() is distinct from p_user or not public.is_family() then
   raise insufficient_privilege;
 end if;
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) not between 1 and 300 then
   raise exception 'Invalid changes';
 end if;
 for change in select * from jsonb_to_recordset(p_changes) as c(key text,value boolean,expected timestamptz) order by key loop
   if length(change.key) not between 1 and 512 or result ? change.key then raise exception 'Invalid key'; end if;
   insert into public.school_v2_progress as existing(user_id,item_key,completed,updated_at)
   values(p_user,change.key,change.value,clock_timestamp())
   on conflict(user_id,item_key) do update set completed=excluded.completed,
     updated_at=case when existing.completed=excluded.completed then existing.updated_at
                     else greatest(clock_timestamp(),existing.updated_at+interval '1 microsecond') end
   where existing.updated_at=change.expected or existing.completed=excluded.completed
   returning updated_at into stamp;
   if not found then raise exception 'Progress changed' using errcode='PT409'; end if;
   result := result || jsonb_build_object(change.key,stamp);
 end loop;
 return result;
end $$;
revoke all on function public.save_school_progress(uuid,jsonb) from public,anon;
grant execute on function public.save_school_progress(uuid,jsonb) to authenticated;
