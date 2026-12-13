-- Proposed My Quest migration. Apply only to the approved development database before preview testing.
-- Family members share a single collection in the existing single-family app.
-- All writes go through authenticated server routes; no direct client writes.
create table if not exists public.quest_progress (
 badge_id text primary key,
 content_version integer not null check (content_version > 0),
 checked text[] not null default '{}',
 status text not null check (status in ('in_progress','awaiting_review','earned')),
 earned_at timestamptz,
 updated_at timestamptz not null default now(),
 constraint quest_earned_date check ((status = 'earned') = (earned_at is not null))
);
alter table public.quest_progress enable row level security;
revoke all on public.quest_progress from public, anon, authenticated;
grant select, insert, update on public.quest_progress to service_role;
