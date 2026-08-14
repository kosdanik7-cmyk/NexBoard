begin;

alter table plan_entitlements drop constraint if exists plan_entitlements_plan_id_check;
alter table plan_entitlements add constraint plan_entitlements_plan_id_check
  check(plan_id in ('free','pro','ultra','business','enterprise')) not valid;

insert into plan_entitlements(plan_id,name,catalogue_version,entitlements) values
('free','Free',3,'{"catalogue_version":3,"workspace_limit":1,"project_limit":10,"collaborator_limit":3,"storage_bytes":268435456,"storage_bytes_per_seat":0,"minimum_paid_seats":0,"max_file_bytes":26214400,"max_image_bytes":10485760,"max_pdf_bytes":10485760,"max_office_bytes":10485760,"max_video_bytes":26214400,"max_audio_bytes":15728640,"max_video_duration_seconds":120,"max_files_per_upload":5,"max_concurrent_uploads":2,"version_retention_days":30,"recycle_retention_days":7,"ai_monthly_requests":20,"ai_monthly_requests_per_seat":0,"ai_monthly_tokens":250000,"ai_file_ingestion":false,"ai_image_generation":false,"guest_review":false,"advanced_sharing":false,"public_portal":false,"template_allowance":"community","integration_allowance":"basic","api_platform":false,"branded_exports":false,"enterprise_controls":false,"export_resolution":"1080p","grace_period_days":3,"realtime_collaboration":true}'),
('pro','Pro',3,'{"catalogue_version":3,"workspace_limit":3,"project_limit":50,"collaborator_limit":15,"storage_bytes":2684354560,"storage_bytes_per_seat":0,"minimum_paid_seats":1,"max_file_bytes":209715200,"max_image_bytes":104857600,"max_pdf_bytes":52428800,"max_office_bytes":52428800,"max_video_bytes":209715200,"max_audio_bytes":78643200,"max_video_duration_seconds":900,"max_files_per_upload":15,"max_concurrent_uploads":6,"version_retention_days":90,"recycle_retention_days":30,"ai_monthly_requests":100,"ai_monthly_requests_per_seat":0,"ai_monthly_tokens":2000000,"ai_file_ingestion":true,"ai_image_generation":true,"guest_review":true,"advanced_sharing":true,"public_portal":false,"template_allowance":"private","integration_allowance":"standard","api_platform":false,"branded_exports":false,"enterprise_controls":false,"export_resolution":"1440p","grace_period_days":7,"realtime_collaboration":true}'),
('ultra','Ultra',3,'{"catalogue_version":3,"workspace_limit":10,"project_limit":0,"collaborator_limit":0,"storage_bytes":16106127360,"storage_bytes_per_seat":0,"minimum_paid_seats":1,"max_file_bytes":786432000,"max_image_bytes":524288000,"max_pdf_bytes":157286400,"max_office_bytes":157286400,"max_video_bytes":786432000,"max_audio_bytes":262144000,"max_video_duration_seconds":3600,"max_files_per_upload":30,"max_concurrent_uploads":12,"version_retention_days":0,"recycle_retention_days":90,"ai_monthly_requests":400,"ai_monthly_requests_per_seat":0,"ai_monthly_tokens":10000000,"ai_file_ingestion":true,"ai_image_generation":true,"guest_review":true,"advanced_sharing":true,"public_portal":true,"template_allowance":"workspace","integration_allowance":"advanced","api_platform":false,"branded_exports":false,"enterprise_controls":false,"export_resolution":"4k","grace_period_days":14,"realtime_collaboration":true}'),
('business','Business',3,'{"catalogue_version":3,"workspace_limit":0,"project_limit":0,"collaborator_limit":0,"storage_bytes":0,"storage_bytes_per_seat":53687091200,"minimum_paid_seats":2,"max_file_bytes":2147483648,"max_image_bytes":1073741824,"max_pdf_bytes":524288000,"max_office_bytes":524288000,"max_video_bytes":2147483648,"max_audio_bytes":524288000,"max_video_duration_seconds":0,"max_files_per_upload":50,"max_concurrent_uploads":20,"version_retention_days":0,"recycle_retention_days":180,"ai_monthly_requests":0,"ai_monthly_requests_per_seat":1000,"ai_monthly_tokens":50000000,"ai_file_ingestion":true,"ai_image_generation":true,"guest_review":true,"advanced_sharing":true,"public_portal":true,"template_allowance":"workspace","integration_allowance":"business","api_platform":true,"branded_exports":true,"enterprise_controls":false,"export_resolution":"4k","grace_period_days":14,"realtime_collaboration":true}'),
('enterprise','Enterprise',3,'{"catalogue_version":3,"workspace_limit":0,"project_limit":0,"collaborator_limit":0,"storage_bytes":0,"storage_bytes_per_seat":0,"minimum_paid_seats":1,"max_file_bytes":0,"max_image_bytes":0,"max_pdf_bytes":0,"max_office_bytes":0,"max_video_bytes":0,"max_audio_bytes":0,"max_video_duration_seconds":0,"max_files_per_upload":50,"max_concurrent_uploads":30,"version_retention_days":0,"recycle_retention_days":365,"ai_monthly_requests":0,"ai_monthly_requests_per_seat":0,"ai_monthly_tokens":0,"ai_file_ingestion":true,"ai_image_generation":true,"guest_review":true,"advanced_sharing":true,"public_portal":true,"template_allowance":"enterprise","integration_allowance":"enterprise","api_platform":true,"branded_exports":true,"enterprise_controls":true,"export_resolution":"4k","grace_period_days":30,"realtime_collaboration":true}')
on conflict(plan_id) do update set name=excluded.name,catalogue_version=excluded.catalogue_version,entitlements=excluded.entitlements,updated_at=now();

alter table plan_entitlements validate constraint plan_entitlements_plan_id_check;

alter table subscriptions add column if not exists seat_count integer not null default 1;
alter table subscriptions drop constraint if exists subscriptions_seat_count_check;
alter table subscriptions add constraint subscriptions_seat_count_check check(seat_count between 1 and 100000) not valid;
update subscriptions set seat_count=greatest(1,seat_count);
alter table subscriptions validate constraint subscriptions_seat_count_check;

create table if not exists workspace_seat_assignments (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  assigned_by uuid references profiles(id) on delete set null,
  assigned_at timestamptz not null default now(),
  released_at timestamptz,
  release_reason text,
  primary key(workspace_id,user_id)
);
create index if not exists workspace_seat_assignments_active_idx on workspace_seat_assignments(workspace_id,assigned_at) where released_at is null;

insert into workspace_seat_assignments(workspace_id,user_id,assigned_by)
select wm.workspace_id,wm.user_id,w.owner_id
from workspace_members wm join workspaces w on w.id=wm.workspace_id
where w.plan_id='business' and wm.status='active' and wm.role in ('owner','admin','editor')
on conflict(workspace_id,user_id) do update set released_at=null,release_reason=null;

alter table workspace_seat_assignments enable row level security;
revoke all on workspace_seat_assignments from anon,authenticated;
grant select on workspace_seat_assignments to authenticated;
drop policy if exists workspace_seat_assignments_admin_read on workspace_seat_assignments;
create policy workspace_seat_assignments_admin_read on workspace_seat_assignments for select
  using(workspace_role(workspace_id) in ('owner','admin'));

create or replace function business_seat_capacity(target_workspace uuid)
returns table(purchased integer,assigned integer,available integer)
language sql stable security definer set search_path=public,pg_catalog as $$
  with latest as (
    select case when coalesce(s.plan_id,w.plan_id)='business' then greatest(2,coalesce(s.seat_count,2)) else 0 end purchased
    from workspaces w left join lateral (
      select plan_id,seat_count from subscriptions
      where workspace_id=w.id and status in ('active','trialing','past_due') order by updated_at desc limit 1
    ) s on true where w.id=target_workspace and w.deleted_at is null
  ), used as (
    select count(*)::integer assigned from workspace_seat_assignments where workspace_id=target_workspace and released_at is null
  )
  select latest.purchased,used.assigned,greatest(0,latest.purchased-used.assigned) from latest,used
$$;
revoke all on function business_seat_capacity(uuid) from public,anon;
grant execute on function business_seat_capacity(uuid) to authenticated,service_role;

insert into feature_flags(key,enabled,rules) values
('five_plan_catalogue',true,'{"catalogueVersion":3}'),
('business_seat_ledger',true,'{"minimumSeats":2,"storageBytesPerSeat":53687091200,"aiRequestsPerSeat":1000}'),
('business_api_platform',true,'{"minimumPlan":"business"}')
on conflict(key) do update set enabled=excluded.enabled,rules=excluded.rules,updated_at=now();

insert into schema_migrations(version,name) values('20260809044631','business_plan_seat_ledger') on conflict(version) do nothing;

commit;
