create table explore.research_request (
 id boolean primary key default true check(id),
 requested_at timestamptz,
 fulfilled_at timestamptz,
 last_result text check(last_result in ('success','partial','failed'))
);
insert into explore.research_request(id) values(true);
alter table explore.research_request enable row level security;
revoke all on explore.research_request from public,anon,authenticated;
grant select,update on explore.research_request to explore_researcher;
create policy research_request_read on explore.research_request for select to explore_researcher using(true);
create policy research_request_update on explore.research_request for update to explore_researcher using(true) with check(true);
create function public.explore_research_request(p_submit boolean default false) returns jsonb language plpgsql security definer set search_path='' as $$
declare r explore.research_request;
begin
 if auth.uid() is null or not exists(select 1 from public.family_members where user_id=auth.uid()) then raise exception 'Unauthorized' using errcode='42501'; end if;
 if p_submit then
  update explore.research_request set requested_at=now(),last_result=null where id and (requested_at is null or fulfilled_at>=requested_at);
 end if;
 select * into r from explore.research_request where id;
 return jsonb_build_object('requested_at',r.requested_at,'fulfilled_at',r.fulfilled_at,'pending',r.requested_at is not null and (r.fulfilled_at is null or r.fulfilled_at<r.requested_at),'last_result',r.last_result);
end $$;
revoke all on function public.explore_research_request(boolean) from public,anon;
grant execute on function public.explore_research_request(boolean) to authenticated;
