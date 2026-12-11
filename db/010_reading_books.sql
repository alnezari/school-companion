-- My Books: isolated family reading records, private covers, atomic progress.
create table public.reading_books (
 id uuid primary key default gen_random_uuid(),
 title text not null check (length(trim(title)) between 1 and 300),
 cover_path text not null,
 isbn text,
 metadata jsonb,
 lookup_status text not null default 'unmatched' check (lookup_status in ('matched','unmatched')),
 total_pages integer not null check (total_pages between 1 and 10000),
 current_page integer not null default 0,
 started_at timestamptz not null default now(),
 completed_at timestamptz,
 check (current_page between 0 and total_pages),
 check ((completed_at is not null) = (current_page = total_pages))
);
create table public.reading_sessions (
 id uuid primary key default gen_random_uuid(),
 book_id uuid not null references public.reading_books(id) on delete cascade,
 previous_page integer not null,
 current_page integer not null,
 recorded_at timestamptz not null default now()
);
alter table public.reading_books enable row level security;
alter table public.reading_sessions enable row level security;
create policy reading_family_books on public.reading_books for all to authenticated using (public.is_family()) with check (public.is_family());
create policy reading_family_sessions on public.reading_sessions for all to authenticated using (public.is_family()) with check (public.is_family());
grant select,insert,update,delete on public.reading_books,public.reading_sessions to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('book-covers','book-covers',false,2097152,array['image/jpeg']) on conflict(id) do nothing;
create policy reading_family_covers on storage.objects for all to authenticated using (bucket_id='book-covers' and public.is_family()) with check (bucket_id='book-covers' and public.is_family());
create function public.record_reading_page(p_book uuid,p_page integer,p_expected integer) returns public.reading_books language plpgsql security invoker set search_path='' as $$
declare b public.reading_books;
begin
 select * into b from public.reading_books where id=p_book for update;
 if not found then raise exception 'Book not found'; end if;
 if p_page is null or p_page<0 or p_page>b.total_pages then raise exception 'Invalid page'; end if;
 if b.current_page=p_page then return b; end if;
 if b.current_page<>p_expected then raise exception 'Progress changed. Refresh and try again.'; end if;
 insert into public.reading_sessions(book_id,previous_page,current_page) values(b.id,b.current_page,p_page);
 update public.reading_books set current_page=p_page, completed_at=case when p_page=total_pages then coalesce(completed_at,now()) else null end where id=b.id returning * into b;
 return b;
end $$;
revoke all on function public.record_reading_page(uuid,integer,integer) from public,anon;
grant execute on function public.record_reading_page(uuid,integer,integer) to authenticated;
