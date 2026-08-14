begin;

update plan_entitlements set catalogue_version=2,entitlements=entitlements||case plan_id
  when 'free' then '{"catalogue_version":2,"recycle_retention_days":7}'::jsonb
  when 'pro' then '{"catalogue_version":2,"recycle_retention_days":30}'::jsonb
  when 'ultra' then '{"catalogue_version":2,"recycle_retention_days":90}'::jsonb
  when 'enterprise' then '{"catalogue_version":2,"recycle_retention_days":365}'::jsonb
  else '{"catalogue_version":2,"recycle_retention_days":7}'::jsonb end,
  updated_at=now();

alter table project_snapshots add column if not exists description text;
alter table project_snapshots add column if not exists object_count integer not null default 0;
alter table project_snapshots add column if not exists validation_warnings jsonb not null default '[]'::jsonb;

alter table project_branches add column if not exists deleted_at timestamptz;
alter table project_branches add column if not exists deleted_by uuid references profiles(id);
alter table project_branches add column if not exists purge_after timestamptz;

alter table live_sessions add column if not exists heartbeat_at timestamptz not null default now();
alter table live_sessions add column if not exists presence_status text not null default 'away';
alter table live_sessions add column if not exists page_visible boolean not null default false;
alter table live_sessions drop constraint if exists live_sessions_presence_status_check;
alter table live_sessions add constraint live_sessions_presence_status_check check(presence_status in ('active','away'));
create index if not exists live_sessions_project_heartbeat_idx on live_sessions(project_id,heartbeat_at desc) where disconnected_at is null;

alter table project_operations drop constraint if exists project_operations_status_check;
alter table project_operations add constraint project_operations_status_check check(status in ('applied','duplicate','conflict','rejected','no_op'));

create index if not exists projects_recycle_bin_idx on projects(owner_id,deleted_at desc) where deleted_at is not null;
create index if not exists objects_recycle_bin_idx on canvas_objects(project_id,deleted_at desc) where deleted_at is not null;
create index if not exists assets_recycle_bin_idx on assets(owner_id,deleted_at desc) where deleted_at is not null;
create index if not exists branches_recycle_bin_idx on project_branches(created_by,deleted_at desc) where deleted_at is not null;

insert into schema_migrations(version,name)
values('20260805031000','history_recycle_completion')
on conflict(version) do nothing;

commit;
