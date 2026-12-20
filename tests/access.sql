-- Run only on a disposable, freshly bootstrapped Supabase database.
begin;
insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002');
insert into public.family_members(user_id) values ('00000000-0000-4000-8000-000000000001');
insert into public.settings(key,value) values
 ('child_name','Fixture'), ('login_pin_hash',extensions.crypt(repeat('a',64),extensions.gen_salt('bf',6)));

do $$ begin
 if not exists(select from storage.buckets where id='book-covers' and not public and file_size_limit=2097152 and allowed_mime_types=array['image/jpeg']) then raise exception 'Unsafe cover bucket'; end if;
end $$;
set local role service_role;
do $$
begin
 if public.check_login_pin(repeat('a',64)) is distinct from 'ok' then raise exception 'Valid PIN rejected'; end if;
 for attempt in 1..5 loop
  if public.check_login_pin(repeat('b',64)) is distinct from
    (case when attempt = 5 then 'locked' else 'wrong' end)
  then raise exception 'Incorrect attempt limit'; end if;
 end loop;
 if public.check_login_pin(repeat('a',64)) is distinct from 'locked' then raise exception 'Cooldown bypassed'; end if;
end $$;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
do $$
declare book uuid;
begin
 if public.school_snapshot() is null or (select count(*) from public.settings) <> 1
    or not exists (select from public.settings where key='child_name')
 then raise exception 'Family read scope is incorrect'; end if;
 if has_function_privilege('authenticated','public.check_login_pin(text)','execute')
    or has_table_privilege('authenticated','public.quest_progress','select')
    or has_function_privilege('anon','public.school_snapshot(integer)','execute')
 then raise exception 'Privileged API exposed'; end if;
 if has_table_privilege('anon','public.home_routine','select') or has_table_privilege('authenticated','public.home_routine','delete') then raise exception 'Routine permission leak'; end if;
 insert into public.home_routine(user_id,revision,items,day) values(auth.uid(),1,'[]',current_date);
 update public.home_routine set revision=2 where user_id=auth.uid() and revision=1;
 if not found then raise exception 'Routine owner cannot edit'; end if;
 begin
  update public.home_routine set user_id='00000000-0000-4000-8000-000000000002';
  raise exception 'Routine owner changed';
 exception when insufficient_privilege then null; end;
 insert into public.school_v2_progress(user_id,item_key,completed) values (auth.uid(),'fixture',true);
 insert into public.reading_books(title,cover_path,total_pages) values ('Fixture','fixture.jpg',10) returning id into book;
 insert into storage.objects(bucket_id,name) values('book-covers','fixture.jpg');
 if not exists(select from storage.objects where name='fixture.jpg') then raise exception 'Storage unavailable'; end if;
 begin
  insert into storage.objects(bucket_id,name) values('other','fixture.jpg');
  raise exception 'Wrong bucket write allowed';
 exception when insufficient_privilege then null; end;
 perform public.record_reading_page(book,5,0);
 begin
  perform public.record_reading_page(book,6,0);
  raise exception 'Stale update succeeded';
 exception when raise_exception then
  if sqlerrm <> 'Progress changed. Refresh and try again.' then raise; end if;
 end;
 perform public.record_reading_page(book,10,5);
 delete from public.reading_books where id=book;
 if found then raise exception 'Completed book deleted'; end if;
end $$;

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
do $$
begin
 if exists(select from public.home_routine) then raise exception 'Private schedule visible'; end if;
 update public.home_routine set revision=3;
 if found then raise exception 'Private schedule changed'; end if;
 if exists(select from storage.objects) then raise exception 'Private objects visible'; end if;
 begin
  insert into storage.objects(bucket_id,name) values('book-covers','other.jpg');
  raise exception 'Nonmember uploaded';
 exception when insufficient_privilege then null; end;
 if public.school_snapshot() is not null or exists (select from public.reading_books)
    or exists (select from public.settings) or exists (select from public.school_v2_progress)
    or exists (select from public.family_members)
 then raise exception 'Nonmember read family data'; end if;
 begin
  insert into public.school_v2_progress(user_id,item_key,completed) values (auth.uid(),'fixture',true);
  raise exception 'Nonmember wrote progress';
 exception when insufficient_privilege then null;
 end;
end $$;
rollback;
