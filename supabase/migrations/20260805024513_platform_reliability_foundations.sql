-- Compatibility hardening, resumable account deletion, worker recovery and
-- non-destructive history foundations.

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('nexboard-assets','nexboard-assets',false,null,null)
on conflict(id) do update set public=false;

alter table admin_roles drop constraint if exists admin_roles_role_check;
alter table admin_roles add constraint admin_roles_role_check
  check(role in ('owner','administrator','support','analyst','billing','security','operations','moderator'));

-- Workspace ownership follows the same canonical invariant as projects.
update workspace_members wm set role='admin',updated_at=now()
from workspaces w where w.id=wm.workspace_id and wm.role='owner' and wm.user_id<>w.owner_id;
insert into workspace_members(workspace_id,user_id,role,status,joined_at)
select id,owner_id,'owner','active',created_at from workspaces
on conflict(workspace_id,user_id) do update set role='owner',status='active',updated_at=now();
create unique index if not exists workspace_members_one_active_owner_idx
  on workspace_members(workspace_id) where role='owner' and status='active';

create or replace function sync_workspace_owner_membership() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if tg_op='UPDATE' and old.owner_id is distinct from new.owner_id then
    update workspace_members set role='admin',updated_at=now()
      where workspace_id=new.id and user_id=old.owner_id and role='owner';
  end if;
  insert into workspace_members(workspace_id,user_id,role,status,joined_at)
    values(new.id,new.owner_id,'owner','active',now())
    on conflict(workspace_id,user_id) do update set role='owner',status='active',updated_at=now();
  return new;
end $$;
drop trigger if exists workspaces_sync_owner_membership on workspaces;
create trigger workspaces_sync_owner_membership after insert or update of owner_id on workspaces
  for each row execute function sync_workspace_owner_membership();

create or replace function enforce_workspace_owner_member() returns trigger
language plpgsql security definer set search_path=public as $$
declare canonical_owner uuid;
begin
  if tg_op='DELETE' then
    select owner_id into canonical_owner from workspaces where id=old.workspace_id;
    if old.user_id=canonical_owner and old.role='owner' and old.status='active' then
      raise exception using errcode='23514',message='The canonical workspace owner membership cannot be removed.';
    end if;
    return old;
  end if;
  select owner_id into canonical_owner from workspaces where id=new.workspace_id;
  if new.role='owner' and new.user_id<>canonical_owner then
    raise exception using errcode='23514',message='Only workspaces.owner_id may hold the workspace owner role.';
  end if;
  if new.user_id=canonical_owner and (new.role<>'owner' or new.status<>'active') then
    raise exception using errcode='23514',message='The canonical workspace owner must remain active.';
  end if;
  return new;
end $$;
drop trigger if exists workspace_members_enforce_owner on workspace_members;
create trigger workspace_members_enforce_owner before insert or update or delete on workspace_members
  for each row execute function enforce_workspace_owner_member();

-- Indexed compatibility scope is authoritative; JSON cannot claim a different
-- owner/project/workspace than the indexed columns used by authorization.
create or replace function validate_app_record_scope() returns trigger
language plpgsql security definer set search_path=public as $$
declare json_project text; json_workspace text;
begin
  json_project:=coalesce(new.data->>'project_id',new.data->>'projectId');
  json_workspace:=coalesce(new.data->>'workspace_id',new.data->>'workspaceId');
  if json_project is not null and json_project<>coalesce(new.project_id::text,'') then
    raise exception using errcode='23514',message='Compatibility project scope does not match its indexed scope.';
  end if;
  if json_workspace is not null and json_workspace<>coalesce(new.workspace_id::text,'') then
    raise exception using errcode='23514',message='Compatibility workspace scope does not match its indexed scope.';
  end if;
  return new;
end $$;
drop trigger if exists app_records_validate_scope on app_records;
create trigger app_records_validate_scope before insert or update on app_records
  for each row execute function validate_app_record_scope();

create table if not exists account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references profiles(id),
  status text not null default 'pending' check(status in ('pending','cancelled','processing','failed','completed')),
  decisions jsonb not null default '{}',
  current_step text not null default 'scheduled',
  scheduled_for timestamptz not null,
  requested_at timestamptz not null default now(),
  cancelled_at timestamptz,
  processing_started_at timestamptz,
  completed_at timestamptz,
  last_error text,
  attempts integer not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists account_deletion_due_idx on account_deletion_requests(scheduled_for) where status='pending';

alter table jobs add column if not exists queue_name text not null default 'default';
alter table jobs add column if not exists idempotency_key text;
alter table jobs add column if not exists lock_expires_at timestamptz;
alter table jobs add column if not exists started_at timestamptz;
alter table jobs add column if not exists cancel_requested_at timestamptz;
alter table jobs add column if not exists dead_lettered_at timestamptz;
alter table jobs add column if not exists error_code text;
alter table jobs add column if not exists failure_reason jsonb;
alter table jobs add column if not exists processing_duration_ms bigint;
alter table jobs drop constraint if exists jobs_status_check;
alter table jobs add constraint jobs_status_check check(status in ('queued','running','retry','completed','failed','dead_letter','cancelled'));
create unique index if not exists jobs_idempotency_unique_idx on jobs(idempotency_key) where idempotency_key is not null;
create index if not exists jobs_stale_lock_idx on jobs(lock_expires_at) where status='running';
update jobs set queue_name=split_part(type,'.',1) where queue_name='default';

create table if not exists worker_heartbeats (
  worker_id text primary key,
  queues text[] not null default '{}',
  started_at timestamptz not null default now(),
  heartbeat_at timestamptz not null default now(),
  current_job_id uuid references jobs(id) on delete set null,
  metadata jsonb not null default '{}'
);
create index if not exists worker_heartbeats_fresh_idx on worker_heartbeats(heartbeat_at desc);

create table if not exists external_service_health (
  service text primary key,
  state text not null default 'unknown' check(state in ('healthy','degraded','unavailable','unknown')),
  consecutive_failures integer not null default 0,
  last_success_at timestamptz,
  last_failure_at timestamptz,
  average_latency_ms numeric,
  details jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists integration_oauth_states (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  user_id uuid not null references profiles(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  state_hash text not null unique,
  pkce_verifier_ciphertext text not null,
  return_to text not null default '/Profile?tab=integrations',
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists integration_oauth_states_expiry_idx on integration_oauth_states(provider,expires_at) where consumed_at is null;

-- Named checkpoints may share a revision; automatic checkpoints remain
-- idempotent. Empty boards are represented by [] in both API and worker paths.
alter table project_snapshots drop constraint if exists project_snapshots_project_id_revision_reason_key;
alter table project_snapshots add column if not exists retention_exempt boolean not null default false;
alter table project_snapshots add column if not exists source_branch_id uuid;
create unique index if not exists project_snapshots_periodic_unique_idx
  on project_snapshots(project_id,revision,reason) where reason='periodic';

create table if not exists project_branches (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references projects(id) on delete cascade,
  source_project_id uuid not null references projects(id) on delete cascade,
  source_snapshot_id uuid not null references project_snapshots(id),
  name text not null check(length(name) between 1 and 160),
  status text not null default 'active' check(status in ('active','merged','archived')),
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  merged_at timestamptz
);
create index if not exists project_branches_source_idx on project_branches(source_project_id,status,created_at desc);
do $$ begin
  alter table project_snapshots add constraint project_snapshots_source_branch_fk foreign key(source_branch_id) references project_branches(id) on delete set null;
exception when duplicate_object then null; end $$;

alter table projects add column if not exists deleted_by uuid references profiles(id);
alter table projects add column if not exists purge_after timestamptz;
alter table canvas_objects add column if not exists deleted_by uuid references profiles(id);
alter table canvas_objects add column if not exists purge_after timestamptz;
alter table assets add column if not exists deleted_by uuid references profiles(id);
alter table assets add column if not exists purge_after timestamptz;

alter table account_deletion_requests enable row level security;
alter table worker_heartbeats enable row level security;
alter table external_service_health enable row level security;
alter table integration_oauth_states enable row level security;
alter table project_branches enable row level security;
create policy project_branches_read on project_branches for select using(has_project_role(source_project_id,'viewer') or has_project_role(project_id,'viewer'));
revoke all on account_deletion_requests,worker_heartbeats,external_service_health,integration_oauth_states from anon,authenticated;
revoke all on function sync_workspace_owner_membership(),enforce_workspace_owner_member(),validate_app_record_scope() from public,anon,authenticated;

insert into schema_migrations(version,name)
values('20260805024513','platform_reliability_foundations')
on conflict(version) do nothing;
