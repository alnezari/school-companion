-- Admin-only insert of a new verified week. Never updates existing weeks.
create table school_ingest.publications (
 submission_id uuid primary key references school_ingest.submissions(id),
 week_id uuid not null unique references public.weeks(id),
 published_at timestamptz not null default now()
);
alter table school_ingest.publications enable row level security;
revoke all on school_ingest.publications from public,anon,authenticated,service_role;
create function school_ingest.publish_new_v1(p_submission uuid,p_plan_path text,p_timetable_path text)
returns uuid language plpgsql security invoker set search_path=pg_catalog,school_ingest as $publish$
declare s school_ingest.submissions%rowtype; cfg school_ingest.profiles%rowtype; p jsonb; a date; b date; t uuid; w uuid; x jsonb; k jsonb; n integer;
begin
 select * into s from school_ingest.submissions where id=p_submission for update;
 if not found then raise exception 'Unknown submission'; end if;
 select * into cfg from school_ingest.profiles where id=s.profile_id for share;
 if not found or not cfg.active or cfg.configuration->>'publication_mode' is distinct from 'verified_new_only' then raise exception 'Publication disabled'; end if;
 if cfg.revision is distinct from s.configuration_revision or s.status<>'needs_review' then raise exception 'Incompatible submission'; end if;
 select week_id into w from school_ingest.publications where submission_id=p_submission;
 if found then return w; end if;
 p:=s.payload; a:=(p#>>'{window,start}')::date; b:=(p#>>'{window,end}')::date;
 if a is null or b is null or extract(dow from a)<>0 or b-a<>4 then raise exception 'Unsupported week'; end if;
 if p#>>'{coverage,schedule}' is distinct from 'complete' or p#>>'{coverage,learning}' is distinct from 'complete' or p->'issues' is distinct from '[]'::jsonb then raise exception 'Incomplete or uncertain input'; end if;
 if coalesce(jsonb_array_length(p->'schedule'),0)=0 or coalesce(jsonb_array_length(p->'learning'),0)=0 then raise exception 'Empty input'; end if;
 if exists(select 1 from public.weeks where start_date=a) then raise exception 'Existing week protected'; end if;
 if not exists(select 1 from storage.objects where bucket_id='documents' and name=p_plan_path) or not exists(select 1 from storage.objects where bucket_id='documents' and name=p_timetable_path) then raise exception 'Original source files required'; end if;
 n:=(p#>>'{window,week_label}')::integer;
 if n is null or n<1 then raise exception 'Invalid week number'; end if;
 for x in select value from jsonb_array_elements(p->'schedule') loop
 if (x->>'date')::date not between a and b or (x->>'sequence')::integer not between 1 and 8 or x->>'sequence' is null or x->>'start_time' is null or x->>'end_time' is null or (x->>'start_time')::time >= (x->>'end_time')::time or coalesce(x->>'subject','') not in ('science','math','reading','reading_comp','vocabulary','spelling','grammar','phonics','writing','writing_mech','english_fluency','arabic','islamic','anoos','hero','pe','art','ai') then raise exception 'Unsupported period'; end if;
 end loop;
 for x in select value from jsonb_array_elements(p->'learning') loop
 select value into k from jsonb_array_elements(p->'schedule') where value->>'id'=x->>'period_id';
 if not found or k->>'date' is distinct from x->>'date' or k->>'subject' is distinct from x->>'subject' or coalesce(x->>'raw_text','')='' then raise exception 'Unverified learning placement'; end if;
 end loop;
 insert into public.timetables(name,valid_from,source_path,class_name,model)
 values('External import week '||n,a,p_timetable_path,cfg.configuration->>'class',p#>>'{processor,model}') returning id into t;
 insert into public.periods(timetable_id,day,slot,start_time,end_time,subject_key,teacher)
 select t,(value->>'date')::date-a,(value->>'sequence')::integer,(value->>'start_time')::time,(value->>'end_time')::time,value->>'subject',value->>'teacher' from jsonb_array_elements(p->'schedule');
 insert into public.weeks(title,term,week_number,start_date,end_date,source_path,confidence,model,timetable_id)
 values('Week '||n,p#>>'{window,term_label}',n,a,b,p_plan_path,'orange',p#>>'{processor,model}',t) returning id into w;
 insert into public.entries(week_id,day,slot,subject_key,plan_subject,lesson,pages,objectives,homework,activity,raw_text,placed)
 select w,(l->>'date')::date-a,(r->>'sequence')::integer,l->>'subject',case when l->>'subject' in ('reading','reading_comp','vocabulary','spelling','grammar','phonics','writing','writing_mech','english_fluency') then 'english' else l->>'subject' end,l->>'title',l->>'pages',l->>'objectives',l->>'homework',l->>'activity',l->>'raw_text',true
 from jsonb_array_elements(p->'learning') l join jsonb_array_elements(p->'schedule') r on r->>'id'=l->>'period_id';
 insert into school_ingest.publications(submission_id,week_id) values(p_submission,w);
 return w;
end $publish$;
revoke all on function school_ingest.publish_new_v1(uuid,text,text) from public,anon,authenticated,service_role;
