-- Additive, private staging foundation. No legacy table changes.
begin;
create schema school_ingest;
revoke all on schema school_ingest from public, anon, authenticated, service_role;
create table school_ingest.profiles (
 id text primary key,
 revision text not null,
 timezone text not null,
 configuration jsonb not null check (jsonb_typeof(configuration)='object'),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table school_ingest.submissions (
 id uuid primary key default gen_random_uuid(),
 profile_id text not null references school_ingest.profiles(id),
 configuration_revision text not null,
 contract_version text not null check (contract_version='1.0'),
 payload jsonb not null check (jsonb_typeof(payload)='object'),
 payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64},
 status text not null default 'needs_review' check (status in ('needs_review','rejected')),
 created_at timestamptz not null default now(),
 unique(profile_id,payload_hash)
);
alter table school_ingest.profiles enable row level security;
alter table school_ingest.submissions enable row level security;
revoke all on all tables in schema school_ingest from public, anon, authenticated, service_role;
-- Admin-only staging; a separate limited production credential is required before unattended publication.
create function school_ingest.stage_v1(p_profile text,p_payload jsonb)
returns uuid language plpgsql security invoker set search_path=pg_catalog,school_ingest as $$
declare cfg school_ingest.profiles%rowtype; result_id uuid;
begin
 select * into cfg from school_ingest.profiles where id=p_profile and active for share;
 if not found then raise exception 'Unknown or inactive profile'; end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or
    p_payload->>'contract_version' is distinct from '1.0' or
    p_payload->>'profile_id' is distinct from cfg.id or
    p_payload->>'config_revision' is distinct from cfg.revision or
    p_payload#>>'{window,timezone}' is distinct from cfg.timezone
 then raise exception 'Incompatible submission'; end if;
 if octet_length(p_payload::text)>1000000 then raise exception 'Payload too large'; end if;
 insert into school_ingest.submissions(profile_id,configuration_revision,contract_version,payload,payload_hash)
 values(cfg.id,cfg.revision,'1.0',p_payload,encode(sha256(convert_to(p_payload::text,'UTF8')),'hex'))
 on conflict(profile_id,payload_hash) do nothing returning id into result_id;
 if result_id is null then
 select id into result_id from school_ingest.submissions where profile_id=cfg.id and payload_hash=encode(sha256(convert_to(p_payload::text,'UTF8')),'hex');
 end if;
 return result_id;
end $$;
revoke all on function school_ingest.stage_v1(text,jsonb) from public, anon, authenticated, service_role;
commit;
),
 status text not null default 'needs_review' check (status in ('needs_review','rejected')),
 created_at timestamptz not null default now(),
 unique(profile_id,payload_hash)
);
alter table school_ingest.profiles enable row level security;
alter table school_ingest.submissions enable row level security;
revoke all on all tables in schema school_ingest from public, anon, authenticated, service_role;
-- Admin-only staging; a separate limited production credential is required before unattended publication.
create function school_ingest.stage_v1(p_profile text,p_payload jsonb)
returns uuid language plpgsql security invoker set search_path=pg_catalog,school_ingest as $$
declare cfg school_ingest.profiles%rowtype; result_id uuid;
begin
 select * into cfg from school_ingest.profiles where id=p_profile and active for share;
 if not found then raise exception 'Unknown or inactive profile'; end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or
    p_payload->>'contract_version' is distinct from '1.0' or
    p_payload->>'profile_id' is distinct from cfg.id or
    p_payload->>'config_revision' is distinct from cfg.revision or
    p_payload#>>'{window,timezone}' is distinct from cfg.timezone
 then raise exception 'Incompatible submission'; end if;
 if octet_length(p_payload::text)>1000000 then raise exception 'Payload too large'; end if;
 insert into school_ingest.submissions(profile_id,configuration_revision,contract_version,payload)
 values(cfg.id,cfg.revision,'1.0',p_payload)
 on conflict(profile_id,payload_hash) do nothing returning id into result_id;
 if result_id is null then
 select id into result_id from school_ingest.submissions where profile_id=cfg.id and payload_hash=encode(sha256(convert_to(p_payload::text,'UTF8')),'hex');
 end if;
 return result_id;
end $$;
revoke all on function school_ingest.stage_v1(text,jsonb) from public, anon, authenticated, service_role;
commit;
