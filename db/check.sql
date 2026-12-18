-- Read-only drift report. Investigate differences, never prune by count.
select
 (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity) as unprotected,
 (select count(*) from pg_indexes where schemaname='public' and indexname in ('quest_one_open','reading_books_isbn','school_items_by_week')) as expected_indexes,
 (select count(*) from storage.buckets where id='book-covers' and not public and file_size_limit=2097152 and allowed_mime_types=array['image/jpeg']) as private_bucket,
 (select count(*) from pg_policies where schemaname='storage' and tablename='objects' and policyname='reading_family_covers' and qual like '%is_family%' and with_check like '%is_family%') as family_policy,
 has_table_privilege('authenticated','public.quest_progress','select') as quest_exposed,
 has_function_privilege('anon','public.school_snapshot(integer)','execute') as public_snapshot,
 has_function_privilege('authenticated','public.check_login_pin(text)','execute') as client_login_check,
 has_function_privilege('anon','public.save_school_progress(uuid,jsonb)','execute') as public_progress,
 (select count(*) from pg_trigger where tgrelid='public.reading_books'::regclass and tgname='reading_revision' and tgenabled='O') as revision_trigger;
