begin;

alter table plan_entitlements add column if not exists catalogue_version integer not null default 1;

insert into plan_entitlements(plan_id,name,catalogue_version,entitlements) values
('free','Free',1,'{"catalogue_version":1,"workspace_limit":1,"project_limit":10,"collaborator_limit":5,"storage_bytes":268435456,"max_file_bytes":26214400,"max_image_bytes":10485760,"max_pdf_bytes":10485760,"max_office_bytes":10485760,"max_video_bytes":26214400,"max_audio_bytes":15728640,"max_video_duration_seconds":120,"max_files_per_upload":5,"max_concurrent_uploads":2,"version_retention_days":30,"ai_monthly_requests":10,"ai_monthly_tokens":250000,"ai_file_ingestion":false,"ai_image_generation":false,"guest_review":false,"advanced_sharing":false,"automation_allowance":0,"public_portal":false,"template_allowance":"community","integration_allowance":"basic","enterprise_controls":false,"export_resolution":"1080p","grace_period_days":3,"realtime_collaboration":true}'),
('pro','Pro',1,'{"catalogue_version":1,"workspace_limit":0,"project_limit":0,"collaborator_limit":25,"storage_bytes":2684354560,"max_file_bytes":209715200,"max_image_bytes":104857600,"max_pdf_bytes":52428800,"max_office_bytes":52428800,"max_video_bytes":209715200,"max_audio_bytes":78643200,"max_video_duration_seconds":900,"max_files_per_upload":15,"max_concurrent_uploads":6,"version_retention_days":90,"ai_monthly_requests":50,"ai_monthly_tokens":2000000,"ai_file_ingestion":true,"ai_image_generation":true,"guest_review":true,"advanced_sharing":true,"automation_allowance":25,"public_portal":false,"template_allowance":"private","integration_allowance":"standard","enterprise_controls":false,"export_resolution":"1440p","grace_period_days":7,"realtime_collaboration":true}'),
('ultra','Ultra',1,'{"catalogue_version":1,"workspace_limit":0,"project_limit":0,"collaborator_limit":100,"storage_bytes":16106127360,"max_file_bytes":786432000,"max_image_bytes":524288000,"max_pdf_bytes":157286400,"max_office_bytes":157286400,"max_video_bytes":786432000,"max_audio_bytes":262144000,"max_video_duration_seconds":3600,"max_files_per_upload":30,"max_concurrent_uploads":12,"version_retention_days":0,"ai_monthly_requests":250,"ai_monthly_tokens":10000000,"ai_file_ingestion":true,"ai_image_generation":true,"guest_review":true,"advanced_sharing":true,"automation_allowance":250,"public_portal":true,"template_allowance":"workspace","integration_allowance":"advanced","enterprise_controls":false,"export_resolution":"4k","grace_period_days":14,"realtime_collaboration":true}'),
('enterprise','Enterprise',1,'{"catalogue_version":1,"workspace_limit":0,"project_limit":0,"collaborator_limit":0,"storage_bytes":0,"max_file_bytes":0,"max_image_bytes":0,"max_pdf_bytes":0,"max_office_bytes":0,"max_video_bytes":0,"max_audio_bytes":0,"max_video_duration_seconds":0,"max_files_per_upload":50,"max_concurrent_uploads":30,"version_retention_days":0,"ai_monthly_requests":0,"ai_monthly_tokens":0,"ai_file_ingestion":true,"ai_image_generation":true,"guest_review":true,"advanced_sharing":true,"automation_allowance":0,"public_portal":true,"template_allowance":"enterprise","integration_allowance":"enterprise","enterprise_controls":true,"export_resolution":"4k","grace_period_days":30,"realtime_collaboration":true}')
on conflict(plan_id) do update set name=excluded.name,catalogue_version=excluded.catalogue_version,entitlements=excluded.entitlements,updated_at=now();

alter table assets add column if not exists storage_category text;
alter table assets add column if not exists verified_mime_type text;
alter table assets add column if not exists classification_source text;
alter table assets add column if not exists counts_toward_quota boolean not null default true;
alter table assets drop constraint if exists assets_storage_category_check;
alter table assets add constraint assets_storage_category_check check(storage_category in (
  'images','video','audio','pdfs','office_documents','spreadsheets','code_text','derivatives','ai_artifacts','other'
)) not valid;

alter table storage_usage add column if not exists reconciliation_status text not null default 'pending';
alter table storage_usage add column if not exists reconciliation_details jsonb not null default '{}';
alter table upload_sessions add column if not exists reservation_released_at timestamptz;
alter table ai_usage add column if not exists reserved_tokens bigint not null default 0 check(reserved_tokens>=0);

create or replace function classify_asset_storage_category(asset_mime text, asset_name text, asset_metadata jsonb default '{}'::jsonb)
returns text language sql immutable set search_path=pg_catalog as $$
  select case
    when lower(coalesce(asset_metadata->>'storagePurpose',asset_metadata->>'assetPurpose',asset_metadata->>'purpose','')) ~ '(thumbnail|preview|derivative|waveform|poster|transcode)' then 'derivatives'
    when lower(coalesce(asset_metadata->>'storagePurpose',asset_metadata->>'assetPurpose',asset_metadata->>'purpose','')) ~ '(^ai[_-]|ai_artifact|generated_ai)' then 'ai_artifacts'
    when lower(coalesce(asset_mime,'')) in ('image/jpg','image/jpeg') or lower(coalesce(asset_mime,'')) like 'image/%' or lower(coalesce(asset_name,'')) ~ '\.(png|jpe?g|gif|webp|avif|svg)$' then 'images'
    when lower(coalesce(asset_mime,'')) like 'video/%' or lower(coalesce(asset_name,'')) ~ '\.(mp4|m4v|mov|webm|avi|mkv)$' then 'video'
    when lower(coalesce(asset_mime,'')) like 'audio/%' or lower(coalesce(asset_name,'')) ~ '\.(mp3|wav|m4a|aac|ogg|oga|flac)$' then 'audio'
    when lower(coalesce(asset_mime,'')) in ('application/pdf','application/x-pdf') or lower(coalesce(asset_name,'')) ~ '\.pdf$' then 'pdfs'
    when lower(coalesce(asset_mime,'')) ~ '(spreadsheet|ms-excel|text/(x-)?csv)' or lower(coalesce(asset_name,'')) ~ '\.(xls|xlsx|xlsm|ods|csv)$' then 'spreadsheets'
    when lower(coalesce(asset_mime,'')) ~ '(wordprocessing|msword|presentation|powerpoint|opendocument\.(text|presentation)|rtf)' or lower(coalesce(asset_name,'')) ~ '\.(doc|docx|odt|rtf|ppt|pptx|ppsx|odp)$' then 'office_documents'
    when lower(coalesce(asset_mime,'')) like 'text/%' or lower(coalesce(asset_mime,'')) ~ '(json|javascript|typescript|xml|yaml|toml|graphql)' or lower(coalesce(asset_name,'')) ~ '\.(txt|md|json|jsx?|tsx?|css|html?|xml|ya?ml|toml|sql|py|java|c|cpp|h|hpp|go|rs|rb|php|swift|kt|scala|sh)$' then 'code_text'
    else 'other'
  end
$$;
revoke all on function classify_asset_storage_category(text,text,jsonb) from public,anon,authenticated;

update assets a set
  storage_category=classify_asset_storage_category(a.mime_type,a.original_name,a.metadata),
  verified_mime_type=case when lower(a.mime_type)='image/jpg' then 'image/jpeg' when lower(a.mime_type)='audio/x-wav' then 'audio/wav' when lower(a.mime_type)='audio/x-m4a' then 'audio/mp4' else lower(a.mime_type) end,
  classification_source=case when coalesce(a.metadata->>'storagePurpose',a.metadata->>'assetPurpose',a.metadata->>'purpose') is not null then 'legacy_metadata' else 'mime_extension_backfill' end,
  counts_toward_quota=not exists(select 1 from assets parent where parent.thumbnail_asset_id=a.id and parent.deleted_at is null)
where a.storage_category is null or a.storage_category='other' or a.verified_mime_type is null;

update assets set counts_toward_quota=false where storage_category='derivatives';
alter table assets alter column storage_category set default 'other';
alter table assets alter column storage_category set not null;
alter table assets validate constraint assets_storage_category_check;
create index if not exists assets_workspace_category_idx on assets(workspace_id,storage_category) where deleted_at is null;

with category_rows as (
  select workspace_id,storage_category,count(*)::bigint asset_count,
    sum(case when counts_toward_quota then size_bytes else 0 end)::bigint bytes,
    sum(size_bytes)::bigint physical_bytes
  from assets where deleted_at is null group by workspace_id,storage_category
), breakdowns as (
  select workspace_id,jsonb_object_agg(storage_category,jsonb_build_object('asset_count',asset_count,'bytes',bytes,'physical_bytes',physical_bytes)) breakdown
  from category_rows group by workspace_id
), totals as (
  select w.id workspace_id,coalesce(sum(case when a.counts_toward_quota then a.size_bytes else 0 end),0)::bigint total_bytes,count(a.id)::bigint asset_count
  from workspaces w left join assets a on a.workspace_id=w.id and a.deleted_at is null where w.deleted_at is null group by w.id
)
insert into storage_usage(workspace_id,total_bytes,asset_count,breakdown,reconciliation_status,reconciliation_details,reconciled_at,updated_at)
select t.workspace_id,t.total_bytes,t.asset_count,coalesce(b.breakdown,'{}'::jsonb),'complete',jsonb_build_object('migration','20260805014555'),now(),now()
from totals t left join breakdowns b using(workspace_id)
on conflict(workspace_id) do update set total_bytes=excluded.total_bytes,asset_count=excluded.asset_count,breakdown=excluded.breakdown,
  reconciliation_status=excluded.reconciliation_status,reconciliation_details=excluded.reconciliation_details,reconciled_at=excluded.reconciled_at,updated_at=now();

insert into feature_flags(key,enabled,rules) values
  ('authoritative_plans',true,'{"catalogueVersion":1}'),
  ('new_storage_accounting',true,'{"categoryVersion":1}'),
  ('all_plan_general_uploads',true,'{}'),
  ('ai_file_entitlement_gate',true,'{}')
on conflict(key) do update set enabled=excluded.enabled,rules=excluded.rules,updated_at=now();

insert into schema_migrations(version,name) values('20260805014555','authoritative_plans_storage_uploads') on conflict(version) do nothing;

commit;
