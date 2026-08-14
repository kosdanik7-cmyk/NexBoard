begin;

alter table board_packages add column if not exists error jsonb;
alter table webhook_deliveries add column if not exists payload jsonb not null default '{}'::jsonb;
alter table webhook_deliveries add column if not exists duration_ms integer;
alter table webhook_deliveries add column if not exists error_code text;

-- Storage classification v2 fixes the final supported-format fall-throughs
-- and safely reclassifies existing rows before rebuilding usage totals.
create or replace function classify_asset_storage_category(asset_mime text, asset_name text, asset_metadata jsonb default '{}'::jsonb)
returns text language sql immutable set search_path=pg_catalog as $$
  select case
    when lower(coalesce(asset_metadata->>'storagePurpose',asset_metadata->>'assetPurpose',asset_metadata->>'purpose','')) ~ '(thumbnail|preview|derivative|waveform|poster|transcode)' then 'derivatives'
    when lower(coalesce(asset_metadata->>'storagePurpose',asset_metadata->>'assetPurpose',asset_metadata->>'purpose','')) ~ '(^ai[_-]|ai_artifact|generated_ai)' then 'ai_artifacts'
    when lower(coalesce(asset_mime,'')) like 'image/%' or lower(coalesce(asset_name,'')) ~ '\.(png|jpe?g|gif|webp|avif|svg)$' then 'images'
    when lower(coalesce(asset_mime,'')) like 'video/%' or lower(coalesce(asset_name,'')) ~ '\.(mp4|m4v|mov|webm|avi|mkv)$' then 'video'
    when lower(coalesce(asset_mime,'')) like 'audio/%' or lower(coalesce(asset_name,'')) ~ '\.(mp3|wav|m4a|aac|ogg|oga|webma|flac)$' then 'audio'
    when lower(coalesce(asset_mime,'')) ~ '(pdf)' or lower(coalesce(asset_name,'')) ~ '\.pdf$' then 'pdfs'
    when lower(coalesce(asset_mime,'')) ~ '(spreadsheet|ms-excel|text/(x-)?csv)' or lower(coalesce(asset_name,'')) ~ '\.(xls|xlsx|xlsm|ods|csv)$' then 'spreadsheets'
    when lower(coalesce(asset_mime,'')) ~ '(wordprocessing|msword|presentation|powerpoint|opendocument\.(text|presentation)|rtf)' or lower(coalesce(asset_name,'')) ~ '\.(doc|docx|odt|rtf|ppt|pptx|ppsx|odp)$' then 'office_documents'
    when lower(coalesce(asset_mime,'')) like 'text/%' or lower(coalesce(asset_mime,'')) ~ '(json|javascript|typescript|xml|yaml|toml|graphql|x-nexboard)' or lower(coalesce(asset_name,'')) ~ '\.(txt|md|json|nexboard|jsx?|tsx?|css|html?|xml|ya?ml|toml|sql|py|java|c|cpp|h|hpp|go|rs|rb|php|swift|kt|scala|sh)$' then 'code_text'
    else 'other'
  end
$$;
revoke all on function classify_asset_storage_category(text,text,jsonb) from public,anon,authenticated;

update assets a set
  storage_category=classify_asset_storage_category(coalesce(a.verified_mime_type,a.mime_type),a.original_name,a.metadata),
  classification_source='mime_extension_backfill_v2',
  counts_toward_quota=case when classify_asset_storage_category(coalesce(a.verified_mime_type,a.mime_type),a.original_name,a.metadata)='derivatives' then false else a.counts_toward_quota end,
  updated_at=now()
where a.storage_category='other'
   or a.storage_category is null
   or lower(a.original_name) like '%.nexboard'
   or lower(coalesce(a.verified_mime_type,a.mime_type))='application/x-nexboard';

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
select t.workspace_id,t.total_bytes,t.asset_count,coalesce(b.breakdown,'{}'::jsonb),'complete',jsonb_build_object('migration','20260806020000','catalogue','storage-v2'),now(),now()
from totals t left join breakdowns b using(workspace_id)
on conflict(workspace_id) do update set total_bytes=excluded.total_bytes,asset_count=excluded.asset_count,breakdown=excluded.breakdown,
  reconciliation_status=excluded.reconciliation_status,reconciliation_details=excluded.reconciliation_details,reconciled_at=excluded.reconciled_at,updated_at=now();
create unique index if not exists workshop_one_active_per_project_idx on workshop_sessions(project_id) where phase<>'ended';
create unique index if not exists structured_records_automation_action_idx on structured_records(project_id,(custom_fields->>'automationRunId'),(custom_fields->>'automationActionIndex')) where custom_fields?'automationRunId' and deleted_at is null;

create table if not exists template_ratings (
  template_id uuid not null references templates_v2(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  rating integer not null check(rating between 1 and 5),
  review text not null default '' check(char_length(review)<=5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(template_id,user_id)
);

create table if not exists template_versions (
  template_id uuid not null references templates_v2(id) on delete cascade,
  version integer not null check(version>0),
  manifest jsonb not null,
  variables jsonb not null default '[]'::jsonb,
  change_summary text not null default '' check(char_length(change_summary)<=2000),
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  primary key(template_id,version)
);

create table if not exists api_token_usage (
  token_id uuid not null references api_tokens(id) on delete cascade,
  minute_bucket timestamptz not null,
  request_count integer not null default 0 check(request_count>=0),
  primary key(token_id,minute_bucket)
);
alter table api_token_usage enable row level security;
create policy api_token_usage_admin on api_token_usage for select using(exists(select 1 from api_tokens t where t.id=token_id and workspace_role(t.workspace_id) in ('owner','admin')));
alter table template_ratings enable row level security;
alter table template_versions enable row level security;
create policy template_ratings_read on template_ratings for select using(
  exists(select 1 from templates_v2 t where t.id=template_id and (t.author_id=auth.uid() or (t.visibility='community' and t.moderation_status='approved') or (t.workspace_id is not null and workspace_role(t.workspace_id) is not null)))
);
create policy template_ratings_own_write on template_ratings for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy template_versions_read on template_versions for select using(
  exists(select 1 from templates_v2 t where t.id=template_id and (t.author_id=auth.uid() or (t.visibility='community' and t.moderation_status='approved') or (t.workspace_id is not null and workspace_role(t.workspace_id) is not null)))
);
revoke insert,update,delete on template_versions from anon,authenticated;

create or replace function refresh_template_rating(target_template uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  update templates_v2 t set rating_sum=coalesce((select sum(rating) from template_ratings where template_id=target_template),0),
    rating_count=coalesce((select count(*) from template_ratings where template_id=target_template),0),updated_at=now()
  where t.id=target_template;
end $$;
revoke all on function refresh_template_rating(uuid) from public,anon,authenticated;

insert into schema_migrations(version,name) values('20260806020000','product_foundation_hardening') on conflict(version) do nothing;
commit;
