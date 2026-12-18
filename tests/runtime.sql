begin;
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000001'), ('00000000-0000-4000-8000-000000000002');
insert into family_members(user_id) values('00000000-0000-4000-8000-000000000001');
do $$
declare d date := (now() at time zone 'Asia/Riyadh')::date; sunday date := d-extract(dow from d)::int;
begin
 insert into school_v2_plans(week_start,week_number,source_url) values(sunday+7,21,'test') on conflict do nothing;
 insert into school_v2_items(id,week_start,subject,kind,title,notes,manual_override) values
 ('task',sunday+7,'English','lesson','Edited','fixture',true),
 ('future',sunday+7,'English','homework','Future','fixture',false);
 update school_v2_items set due_date=sunday+14 where id='future';
 insert into school_v2_progress(user_id,item_key,completed) values('00000000-0000-4000-8000-000000000001','prepare:task',true);
 for i in 1..2 loop
   insert into school_v2_items(id,week_start,subject,kind,title,notes)
   values('task',sunday+7,'English','lesson','Replacement','fixture'),('revised',sunday+7,'Art','lesson','Revision '||i,'fixture')
   on conflict(id) do update set title=excluded.title where not school_v2_items.manual_override;
 end loop;
 begin
   update school_v2_items set title='Bad revision' where id='revised';
   update school_v2_items set kind='invalid' where id='task';
 exception when check_violation then null; end;
 if (select title from school_v2_items where id='task') <> 'Edited' or
 (select title from school_v2_items where id='revised') <> 'Revision 2' then raise exception 'Replay damaged items'; end if;
 insert into quest_progress(badge_id,content_version,status) values('a',1,'in_progress');
 begin
   insert into quest_progress(badge_id,content_version,status) values('b',1,'awaiting_review');
   raise exception 'Multiple active adventures';
 exception when unique_violation then null; end;
end $$;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$
declare snap jsonb := school_snapshot(); changes jsonb; v jsonb; b uuid;
begin
 if not (snap->'completed' ? 'prepare:task') or snap->'items' @> '[{"id":"future"}]' then raise exception 'Incorrect week'; end if;
 changes := jsonb_build_array(jsonb_build_object('key','prepare:task','value',false,'expected',snap->'versions'->>'prepare:task'));
 v := save_school_progress(auth.uid(),changes);
 if v is distinct from save_school_progress(auth.uid(),changes) then raise exception 'Retry changed version'; end if;
 begin
   perform save_school_progress(auth.uid(),'[{"key":"a","value":true},{"key":"prepare:task","value":true}]');
   raise exception 'Stale batch accepted';
 exception when sqlstate 'PT409' then null; end;
 if exists(select from school_v2_progress where item_key='a' or completed) then raise exception 'Partial write'; end if;
 insert into reading_books(title,cover_path,total_pages) values('Sample','',10) returning id into b;
 perform record_reading_page(b,3,0);
 update reading_books set title='Stale' where id=b and revision=0;
 if found then raise exception 'Stale edit accepted'; end if;
end $$;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$ begin
 begin
   perform save_school_progress(auth.uid(),'[{"key":"a","value":true}]');
   raise exception 'Nonmember progress write';
 exception when insufficient_privilege then null; end;
end $$;
rollback;
