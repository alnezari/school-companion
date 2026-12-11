-- Private staging only; no publication.
begin;
create schema school_ingest;
revoke all on schema school_ingest from public, anon, authenticated, service_role;
create table school_ingest.profiles (
 id text primary key, revision text not null, timezone text not null,
 configuration jsonb not null check (jsonb_typeof(configuration)='object'),
 active boolean not null default true, created_at timestamptz not null default now()
);
create table school_ingest.submissions (
 id uuid primary key default gen_random_uuid(),
 profile_id text not null references school_ingest.profiles(id),
 configuration_revision text not null,
 contract_version text not null check (contract_version='1.0'),
 payload jsonb not null check (jsonb_typeof(payload)='object'),
 payload_hash text not null check (length(payload_hash)=64),
 status text not null default 'needs_review' check(status in ('needs_review','rejected')),
 created_at timestamptz not null default now(),
 unique(profile_id,payload_hash)
);
alter table school_ingest.profiles enable row level security;
alter table school_ingest.submissions enable row level security;
revoke all on all tables in schema school_ingest from public, anon, authenticated, service_role;
create function school_ingest.stage_v1(p_profile text,p_payload jsonb)
returns uuid language plpgsql security invoker set search_path=pg_catalog,school_ingest as $stage$
declare cfg school_ingest.profiles%rowtype; result_id uuid; digest_text text;
begin
 select * into cfg from school_ingest.profiles where id=p_profile and active for share;
 if not found then raise exception 'Unknown or inactive profile'; end if;
 if jsonb_typeof(p_payload) is distinct from 'object' or
 p_payload->>'contract_version' is distinct from '1.0' or
 p_payload->>'profile_id' is distinct from cfg.id or
 p_payload->>'config_revision' is distinct from cfg.revision or
 p_payload#>>'{window,timezone}' is distinct from cfg.timezone then raise exception 'Incompatible submission'; end if;
 if octet_length(p_payload::text)>1000000 then raise exception 'Payload too large'; end if;
 digest_text:=encode(sha256(convert_to(p_payload::text,'UTF8')),'hex');
 insert into school_ingest.submissions(profile_id,configuration_revision,contract_version,payload,payload_hash)
 values(cfg.id,cfg.revision,'1.0',p_payload,digest_text)
 on conflict(profile_id,payload_hash) do nothing returning id into result_id;
 if result_id is null then
 select id into result_id from school_ingest.submissions where profile_id=cfg.id and payload_hash=digest_text and payload=p_payload;
 if result_id is null then raise exception 'Submission hash conflict'; end if;
 end if;
 return result_id;
end $stage$;
revoke all on function school_ingest.stage_v1(text,jsonb) from public, anon, authenticated, service_role;
commit;
