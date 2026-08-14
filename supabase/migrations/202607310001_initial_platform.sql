begin;

create extension if not exists pgcrypto;
create extension if not exists citext;

create or replace function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email citext not null unique,
  full_name text not null default '',
  avatar_asset_id uuid,
  profile_colour text not null default '#7c3aed' check(profile_colour ~ '^#[0-9A-Fa-f]{6}$'),
  status text not null default 'active' check(status in ('active','suspended','deletion_pending','deleted')),
  onboarding_completed boolean not null default false,
  default_workspace_id uuid,
  legacy_base44_user_id text unique,
  migration_status text not null default 'native' check(migration_status in ('native','pending','imported','verified','failed')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), last_seen_at timestamptz
);

create table plan_entitlements (
  plan_id text primary key check(plan_id in ('free','pro','ultra','enterprise')),
  name text not null,
  entitlements jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(name) between 1 and 120),
  slug citext not null unique,
  owner_id uuid not null references profiles(id),
  logo_asset_id uuid,
  plan_id text not null default 'free' references plan_entitlements(plan_id),
  settings jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);

create table workspace_members (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role text not null check(role in ('owner','admin','editor','commenter','viewer')),
  status text not null default 'active' check(status in ('invited','active','suspended','left')),
  invited_by uuid references profiles(id), joined_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key(workspace_id,user_id)
);

alter table profiles add constraint profiles_default_workspace_fk foreign key(default_workspace_id) references workspaces(id) on delete set null;

create table projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  owner_id uuid not null references profiles(id),
  name text not null check(length(name) between 1 and 160), description text not null default '',
  revision bigint not null default 0 check(revision>=0),
  thumbnail_asset_id uuid,
  board_theme jsonb not null default '{}', settings jsonb not null default '{}',
  public_share_enabled boolean not null default false, public_share_id text unique,
  legacy_base44_project_id text unique,
  migration_status text not null default 'native' check(migration_status in ('native','pending','imported','verified','failed')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index projects_workspace_updated_idx on projects(workspace_id,updated_at desc) where deleted_at is null;
create index projects_owner_idx on projects(owner_id) where deleted_at is null;

create table project_members (
  project_id uuid not null references projects(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  role text not null check(role in ('owner','admin','editor','commenter','viewer')),
  status text not null default 'active' check(status in ('invited','active','suspended','left')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  primary key(project_id,user_id)
);

create table canvas_objects (
  id text not null check(length(id) between 1 and 200), project_id uuid not null references projects(id) on delete cascade,
  type text not null, x double precision not null default 0, y double precision not null default 0,
  width double precision not null default 100, height double precision not null default 100,
  rotation double precision not null default 0, z_index integer not null default 0,
  parent_id text, locked boolean not null default false, hidden boolean not null default false,
  data jsonb not null default '{}', object_version bigint not null default 0,
  created_by uuid references profiles(id), updated_by uuid references profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  primary key(project_id,id),
  foreign key(project_id,parent_id) references canvas_objects(project_id,id) deferrable initially deferred
);
create index canvas_objects_project_z_idx on canvas_objects(project_id,z_index) where deleted_at is null;
create index canvas_objects_project_updated_idx on canvas_objects(project_id,updated_at desc);
create index canvas_objects_parent_idx on canvas_objects(project_id,parent_id) where parent_id is not null;
create index canvas_objects_type_idx on canvas_objects(project_id,type) where deleted_at is null;
create index canvas_objects_deleted_idx on canvas_objects(project_id,deleted_at) where deleted_at is not null;

create table project_operations (
  operation_id uuid primary key, project_id uuid not null references projects(id) on delete cascade,
  actor_id uuid not null references profiles(id), client_id text not null, client_sequence bigint not null check(client_sequence>=0),
  base_revision bigint not null check(base_revision>=0), result_revision bigint not null check(result_revision>=0),
  operation_type text not null, object_id text, payload jsonb not null default '{}',
  status text not null check(status in ('applied','duplicate','conflict','rejected')),
  created_at timestamptz not null default now(), applied_at timestamptz,
  unique(project_id,client_id,client_sequence)
);
create unique index operations_revision_unique_idx on project_operations(project_id,result_revision) where status='applied';
create index operations_since_revision_idx on project_operations(project_id,result_revision);
create index operations_object_idx on project_operations(project_id,object_id,result_revision) where object_id is not null;
create index operations_actor_idx on project_operations(actor_id,created_at desc);

create table project_snapshots (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade,
  revision bigint not null, snapshot_asset_id uuid, compressed_snapshot jsonb,
  created_by uuid references profiles(id), reason text not null, name text,
  created_at timestamptz not null default now(), unique(project_id,revision,reason)
);
create index snapshots_project_revision_idx on project_snapshots(project_id,revision desc);

create table upload_sessions (
  id uuid primary key, user_id uuid not null references profiles(id), workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid references projects(id) on delete set null, expected_size bigint not null check(expected_size>0), mime_type text not null,
  original_name text not null, object_key text not null unique, state text not null check(state in ('pending','completed','aborted','expired','failed')),
  sha256 text, etag text, expires_at timestamptz not null, completed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index upload_sessions_expiry_idx on upload_sessions(state,expires_at) where state='pending';

create table public_upload_sessions (
  id uuid primary key, purpose text not null check(purpose in ('career_resume')), object_key text not null unique,
  original_name text not null, mime_type text not null, expected_size bigint not null check(expected_size>0), token_hash text not null,
  state text not null check(state in ('pending','completed','expired','deleted')), expires_at timestamptz not null, completed_at timestamptz, consumed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index public_upload_sessions_expiry_idx on public_upload_sessions(state,expires_at);

create table assets (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces(id) on delete cascade,
  owner_id uuid not null references profiles(id), project_id uuid references projects(id) on delete set null,
  storage_provider text not null default 'r2', bucket text not null, object_key text not null unique,
  original_name text not null, mime_type text not null, size_bytes bigint not null check(size_bytes>=0), sha256 text,
  status text not null check(status in ('uploading','processing','ready','failed','quarantined')),
  width integer, height integer, duration_seconds numeric, thumbnail_asset_id uuid references assets(id) on delete set null,
  upload_session_id uuid unique references upload_sessions(id), metadata jsonb not null default '{}',
  legacy_source_url text, legacy_base44_id text unique,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index assets_workspace_idx on assets(workspace_id,created_at desc) where deleted_at is null;
create index assets_project_idx on assets(project_id) where project_id is not null and deleted_at is null;
create index assets_hash_idx on assets(workspace_id,sha256,size_bytes) where sha256 is not null and deleted_at is null;
create index assets_status_idx on assets(status,updated_at);

alter table profiles add constraint profiles_avatar_asset_fk foreign key(avatar_asset_id) references assets(id) on delete set null;
alter table workspaces add constraint workspaces_logo_asset_fk foreign key(logo_asset_id) references assets(id) on delete set null;
alter table projects add constraint projects_thumbnail_asset_fk foreign key(thumbnail_asset_id) references assets(id) on delete set null;
alter table project_snapshots add constraint project_snapshots_asset_fk foreign key(snapshot_asset_id) references assets(id) on delete set null;

create table asset_references (
  asset_id uuid not null references assets(id) on delete cascade, project_id uuid references projects(id) on delete cascade,
  object_id text, reference_type text not null, created_at timestamptz not null default now(),
  primary key(asset_id,project_id,object_id,reference_type)
);

create table invitations (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade, email citext not null, role text not null check(role in ('admin','editor','commenter','viewer')),
  status text not null default 'pending' check(status in ('pending','accepted','declined','revoked','expired')), token_hash text not null unique,
  invited_by uuid not null references profiles(id), accepted_by uuid references profiles(id), accepted_at timestamptz, expires_at timestamptz not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index invitations_email_idx on invitations(email,status);

create table notifications (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade,
  workspace_id uuid references workspaces(id) on delete cascade, project_id uuid references projects(id) on delete cascade,
  type text not null, title text not null, data jsonb not null default '{}', read_at timestamptz,
  created_at timestamptz not null default now(), expires_at timestamptz
);
create index notifications_user_idx on notifications(user_id,created_at desc);

create table project_comments (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade,
  object_id text, author_id uuid not null references profiles(id), body text not null check(length(body)<=10000), position jsonb not null default '{}',
  resolved boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index comments_project_idx on project_comments(project_id,created_at) where deleted_at is null;

create table chat_messages (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade,
  author_id uuid not null references profiles(id), body text not null check(length(body)<=20000), attachments jsonb not null default '[]',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index chat_project_idx on chat_messages(project_id,created_at) where deleted_at is null;

create table meetings (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade,
  host_id uuid not null references profiles(id), status text not null check(status in ('scheduled','active','ended','cancelled')),
  title text not null default '', settings jsonb not null default '{}', started_at timestamptz, ended_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table meeting_messages (
  id uuid primary key default gen_random_uuid(), meeting_id uuid not null references meetings(id) on delete cascade,
  author_id uuid not null references profiles(id), message_type text not null default 'text', body text not null default '', data jsonb not null default '{}',
  created_at timestamptz not null default now(), deleted_at timestamptz
);

create table pdf_annotations (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade, asset_id uuid not null references assets(id) on delete cascade,
  user_id uuid not null references profiles(id), page integer not null check(page>=1), annotation_type text not null, data jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create table pdf_reading_state (
  asset_id uuid not null references assets(id) on delete cascade, user_id uuid not null references profiles(id) on delete cascade,
  page integer not null default 1, zoom numeric not null default 1, state jsonb not null default '{}', updated_at timestamptz not null default now(),
  primary key(asset_id,user_id)
);
create table pdf_document_text (
  asset_id uuid primary key references assets(id) on delete cascade, text_content text, page_index jsonb not null default '[]', status text not null default 'pending', updated_at timestamptz not null default now()
);

create table voice_notes (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade,
  object_id text, owner_id uuid not null references profiles(id), asset_id uuid not null references assets(id),
  duration_seconds numeric, waveform jsonb, transcript text, transcription_status text not null default 'not_requested',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);

create table integration_connections (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references profiles(id), provider text not null, external_account_id text, display_name text,
  status text not null default 'active', scopes text[] not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now(), revoked_at timestamptz,
  unique(workspace_id,user_id,provider,external_account_id)
);
create table integration_tokens (
  connection_id uuid primary key references integration_connections(id) on delete cascade,
  encrypted_access_token bytea, encrypted_refresh_token bytea, expires_at timestamptz, key_version integer not null default 1, updated_at timestamptz not null default now()
);
create table integration_jobs (
  id uuid primary key default gen_random_uuid(), connection_id uuid not null references integration_connections(id) on delete cascade,
  job_type text not null, payload jsonb not null default '{}', status text not null default 'queued', attempts integer not null default 0,
  run_after timestamptz not null default now(), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table usage_events (
  id bigint generated always as identity primary key, user_id uuid references profiles(id) on delete set null,
  workspace_id uuid references workspaces(id) on delete cascade, project_id uuid references projects(id) on delete cascade,
  event_name text not null, properties jsonb not null default '{}', created_at timestamptz not null default now()
);
create index usage_events_name_time_idx on usage_events(event_name,created_at desc);
create index usage_events_workspace_time_idx on usage_events(workspace_id,created_at desc);
create table usage_counters (
  workspace_id uuid not null references workspaces(id) on delete cascade, period_start date not null, counter_key text not null, value bigint not null default 0,
  updated_at timestamptz not null default now(), primary key(workspace_id,period_start,counter_key)
);
create table storage_usage (
  workspace_id uuid primary key references workspaces(id) on delete cascade, total_bytes bigint not null default 0, asset_count bigint not null default 0,
  breakdown jsonb not null default '{}', reconciled_at timestamptz, updated_at timestamptz not null default now()
);
create table ai_usage (
  workspace_id uuid not null references workspaces(id) on delete cascade, user_id uuid not null references profiles(id), period_start date not null,
  requests bigint not null default 0, input_tokens bigint not null default 0, output_tokens bigint not null default 0, cost_micros bigint not null default 0,
  updated_at timestamptz not null default now(), primary key(workspace_id,user_id,period_start)
);

create table billing_customers (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null unique references workspaces(id) on delete cascade,
  user_id uuid references profiles(id), stripe_customer_id text not null unique,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table subscriptions (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid references profiles(id), stripe_subscription_id text not null unique, stripe_customer_id text not null,
  stripe_price_id text, plan_id text not null references plan_entitlements(plan_id), status text not null,
  period_start timestamptz, period_end timestamptz, trial_end timestamptz, cancel_at_period_end boolean not null default false,
  entitlements jsonb not null default '{}', last_webhook_event_id text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index subscriptions_workspace_idx on subscriptions(workspace_id,updated_at desc);
create table subscription_items (
  id uuid primary key default gen_random_uuid(), subscription_id uuid not null references subscriptions(id) on delete cascade,
  stripe_item_id text not null unique, stripe_price_id text not null, quantity integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table stripe_events (
  event_id text primary key, event_type text not null, livemode boolean not null, payload jsonb not null,
  status text not null check(status in ('processing','processed','failed')), attempts integer not null default 1, last_error text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), processed_at timestamptz
);

create table admin_roles (
  user_id uuid not null references profiles(id) on delete cascade, role text not null check(role in ('owner','administrator','support','analyst','billing')),
  mfa_required boolean not null default true, granted_by uuid references profiles(id), granted_at timestamptz not null default now(), revoked_at timestamptz,
  primary key(user_id,role)
);
create table audit_logs (
  id bigint generated always as identity primary key, actor_id uuid references profiles(id) on delete set null,
  action text not null, target_type text, target_id text, workspace_id uuid references workspaces(id) on delete set null,
  reason text, request_id text, ip_address inet, before_value jsonb, after_value jsonb, metadata jsonb not null default '{}', created_at timestamptz not null default now()
);
create index audit_logs_actor_idx on audit_logs(actor_id,created_at desc);
create index audit_logs_target_idx on audit_logs(target_type,target_id,created_at desc);
create table feature_flags (
  id uuid primary key default gen_random_uuid(), key text not null unique, enabled boolean not null default false, rules jsonb not null default '{}',
  updated_by uuid references profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table system_announcements (
  id uuid primary key default gen_random_uuid(), title text not null, body text not null, severity text not null default 'info', starts_at timestamptz, ends_at timestamptz,
  created_by uuid references profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table support_notes (
  id uuid primary key default gen_random_uuid(), user_id uuid references profiles(id) on delete cascade, workspace_id uuid references workspaces(id) on delete cascade,
  author_id uuid not null references profiles(id), body text not null, created_at timestamptz not null default now()
);
create table system_metrics (
  id bigint generated always as identity primary key, metric_name text not null, value double precision not null, dimensions jsonb not null default '{}', recorded_at timestamptz not null default now()
);
create table email_deliveries (
  id uuid primary key default gen_random_uuid(), provider text not null, template text not null, recipient_hash text not null,
  provider_message_id text, status text not null, error_code text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index system_metrics_name_time_idx on system_metrics(metric_name,recorded_at desc);

create table live_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, client_id text not null,
  project_id uuid references projects(id) on delete set null, route text not null default '/', device_category text not null default 'unknown',
  connected_at timestamptz not null default now(), last_activity_at timestamptz not null default now(), disconnected_at timestamptz,
  unique(user_id,client_id)
);
create index live_sessions_active_idx on live_sessions(last_activity_at desc) where disconnected_at is null;

create table jobs (
  id uuid primary key default gen_random_uuid(), type text not null, payload jsonb not null default '{}', status text not null default 'queued' check(status in ('queued','running','retry','completed','failed','cancelled')),
  priority integer not null default 0, attempts integer not null default 0, max_attempts integer not null default 8,
  run_after timestamptz not null default now(), locked_at timestamptz, locked_by text, last_error text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), completed_at timestamptz
);
create index jobs_ready_idx on jobs(priority desc,run_after,created_at) where status in ('queued','retry');
create table migration_state (
  source text not null, entity_type text not null, legacy_id text not null, target_id text, status text not null check(status in ('pending','running','migrated','verified','failed','skipped')),
  checksum text, attempts integer not null default 0, error text, metadata jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key(source,entity_type,legacy_id)
);
-- Transitional home for mature feature records while each feature moves to a
-- dedicated table. This is independent PostgreSQL storage, not a Base44
-- passthrough, and its server-only API enforces project/workspace permissions.
create table app_records (
  id uuid primary key default gen_random_uuid(), entity_name text not null, owner_user_id uuid not null references profiles(id) on delete cascade,
  workspace_id uuid references workspaces(id) on delete cascade, project_id uuid references projects(id) on delete cascade,
  data jsonb not null default '{}', legacy_base44_id text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  unique(entity_name,legacy_base44_id)
);
create index app_records_entity_project_idx on app_records(entity_name,project_id,updated_at desc) where deleted_at is null;
create index app_records_owner_idx on app_records(owner_user_id,entity_name,updated_at desc) where deleted_at is null;
create table schema_migrations (
  version text primary key, name text not null, executed_at timestamptz not null default now()
);
insert into schema_migrations(version,name) values('202607310001','initial_platform');

create or replace function workspace_role(target_workspace uuid, target_user uuid default auth.uid()) returns text
language sql stable security definer set search_path=public as $$
  select role from workspace_members where workspace_id=target_workspace and user_id=target_user and status='active' limit 1
$$;

create or replace function effective_project_role(target_project uuid, target_user uuid default auth.uid()) returns text
language sql stable security definer set search_path=public as $$
  with roles as (
    select pm.role from project_members pm where pm.project_id=target_project and pm.user_id=target_user and pm.status='active'
    union all
    select wm.role from projects p join workspace_members wm on wm.workspace_id=p.workspace_id where p.id=target_project and wm.user_id=target_user and wm.status='active'
  ) select role from roles order by case role when 'owner' then 5 when 'admin' then 4 when 'editor' then 3 when 'commenter' then 2 when 'viewer' then 1 else 0 end desc limit 1
$$;

create or replace function has_project_role(target_project uuid, minimum_role text, target_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path=public as $$
  select coalesce(case effective_project_role(target_project,target_user)
    when 'owner' then 5 when 'admin' then 4 when 'editor' then 3 when 'commenter' then 2 when 'viewer' then 1 else 0 end >=
    case minimum_role when 'owner' then 5 when 'admin' then 4 when 'editor' then 3 when 'commenter' then 2 when 'viewer' then 1 else 99 end,false)
$$;

create or replace function is_platform_admin(target_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select 1 from admin_roles where user_id=target_user and revoked_at is null)
$$;

create or replace function provision_new_user() returns trigger language plpgsql security definer set search_path=public as $$
declare workspace_id uuid := gen_random_uuid(); display_name text; workspace_name text;
begin
  display_name := coalesce(new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name',split_part(new.email,'@',1));
  insert into profiles(id,email,full_name) values(new.id,new.email,display_name);
  workspace_name := display_name || '''s Workspace';
  insert into workspaces(id,name,slug,owner_id,plan_id) values(workspace_id,workspace_name,'workspace-'||substr(workspace_id::text,1,8),new.id,'free');
  insert into workspace_members(workspace_id,user_id,role,status,joined_at) values(workspace_id,new.id,'owner','active',now());
  update profiles set default_workspace_id=workspace_id where id=new.id;
  return new;
end $$;
create trigger auth_user_provisioned after insert on auth.users for each row execute procedure provision_new_user();

do $$ declare table_name text; begin
  foreach table_name in array array['profiles','plan_entitlements','workspaces','workspace_members','projects','project_members','canvas_objects','project_operations','project_snapshots','upload_sessions','public_upload_sessions','assets','asset_references','invitations','notifications','project_comments','chat_messages','meetings','meeting_messages','pdf_annotations','pdf_reading_state','pdf_document_text','voice_notes','integration_connections','integration_tokens','integration_jobs','usage_events','usage_counters','storage_usage','ai_usage','billing_customers','subscriptions','subscription_items','stripe_events','admin_roles','audit_logs','feature_flags','system_announcements','support_notes','system_metrics','email_deliveries','live_sessions','jobs','migration_state','app_records','schema_migrations']
  loop execute format('alter table %I enable row level security',table_name); end loop;
end $$;

create policy profiles_read_self on profiles for select using(id=auth.uid());
create policy profiles_update_self on profiles for update using(id=auth.uid()) with check(id=auth.uid());
create policy plans_read_authenticated on plan_entitlements for select to authenticated using(true);
create policy workspace_members_read on workspace_members for select using(workspace_role(workspace_id) is not null);
create policy workspaces_read on workspaces for select using(workspace_role(id) is not null and deleted_at is null);
create policy projects_read on projects for select using(has_project_role(id,'viewer') and deleted_at is null);
create policy project_members_read on project_members for select using(has_project_role(project_id,'viewer'));
create policy canvas_objects_read on canvas_objects for select using(has_project_role(project_id,'viewer'));
create policy operations_read on project_operations for select using(has_project_role(project_id,'viewer'));
create policy snapshots_read on project_snapshots for select using(has_project_role(project_id,'viewer'));
create policy assets_read on assets for select using(workspace_role(workspace_id) is not null and deleted_at is null);
create policy asset_refs_read on asset_references for select using(has_project_role(project_id,'viewer'));
create policy uploads_read_self on upload_sessions for select using(user_id=auth.uid());
create policy invitations_read_recipient on invitations for select using(email=(select email from profiles where id=auth.uid()) or has_project_role(project_id,'admin'));
create policy notifications_self on notifications for select using(user_id=auth.uid());
create policy notifications_update_self on notifications for update using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy comments_read on project_comments for select using(has_project_role(project_id,'viewer') and deleted_at is null);
create policy comments_insert on project_comments for insert with check(author_id=auth.uid() and has_project_role(project_id,'commenter'));
create policy comments_update_own on project_comments for update using(author_id=auth.uid() and has_project_role(project_id,'commenter')) with check(author_id=auth.uid());
create policy chat_read on chat_messages for select using(has_project_role(project_id,'viewer') and deleted_at is null);
create policy chat_insert on chat_messages for insert with check(author_id=auth.uid() and has_project_role(project_id,'commenter'));
create policy meetings_read on meetings for select using(has_project_role(project_id,'viewer'));
create policy meeting_messages_read on meeting_messages for select using(exists(select 1 from meetings m where m.id=meeting_id and has_project_role(m.project_id,'viewer')));
create policy pdf_annotations_read on pdf_annotations for select using(has_project_role(project_id,'viewer'));
create policy pdf_reading_self on pdf_reading_state for all using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy pdf_text_read on pdf_document_text for select using(exists(select 1 from assets a where a.id=asset_id and workspace_role(a.workspace_id) is not null));
create policy voice_notes_read on voice_notes for select using(has_project_role(project_id,'viewer'));
create policy integrations_read_own on integration_connections for select using(user_id=auth.uid() and workspace_role(workspace_id) is not null);
create policy usage_counters_read on usage_counters for select using(workspace_role(workspace_id) is not null);
create policy storage_usage_read on storage_usage for select using(workspace_role(workspace_id) is not null);
create policy ai_usage_read_own on ai_usage for select using(user_id=auth.uid());
create policy billing_customers_owner on billing_customers for select using(workspace_role(workspace_id) in ('owner','admin'));
create policy subscriptions_owner on subscriptions for select using(workspace_role(workspace_id) in ('owner','admin'));
create policy subscription_items_owner on subscription_items for select using(exists(select 1 from subscriptions s where s.id=subscription_id and workspace_role(s.workspace_id) in ('owner','admin')));
create policy announcements_read on system_announcements for select using((starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()));
create policy live_sessions_self on live_sessions for select using(user_id=auth.uid());
create policy app_records_read on app_records for select using(owner_user_id=auth.uid() or (project_id is not null and has_project_role(project_id,'viewer')) or (workspace_id is not null and workspace_role(workspace_id) is not null));

revoke all on public_upload_sessions,integration_tokens,stripe_events,admin_roles,audit_logs,support_notes,system_metrics,email_deliveries,jobs,migration_state,schema_migrations from anon,authenticated;
-- A browser session may update presentation/preferences only. Account state,
-- migration state, email, plan and administrative fields stay server-owned.
revoke update on profiles from authenticated;
grant update(full_name,avatar_asset_id,profile_colour,onboarding_completed,default_workspace_id) on profiles to authenticated;
grant execute on function workspace_role(uuid,uuid),effective_project_role(uuid,uuid),has_project_role(uuid,text,uuid),is_platform_admin(uuid) to authenticated,service_role;

create or replace function validate_profile_references() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.avatar_asset_id is distinct from old.avatar_asset_id and new.avatar_asset_id is not null and not exists(
    select 1 from assets where id=new.avatar_asset_id and owner_id=new.id and status='ready' and deleted_at is null
  ) then raise exception 'Avatar asset must be a ready asset owned by this profile' using errcode='42501'; end if;
  if new.default_workspace_id is distinct from old.default_workspace_id and new.default_workspace_id is not null and not exists(
    select 1 from workspace_members where workspace_id=new.default_workspace_id and user_id=new.id and status='active'
  ) then raise exception 'Default workspace must be an active membership' using errcode='42501'; end if;
  return new;
end $$;

create trigger profiles_validate_references before update of avatar_asset_id,default_workspace_id on profiles
for each row execute procedure validate_profile_references();
create trigger profiles_updated before update on profiles for each row execute procedure set_updated_at();
create trigger workspaces_updated before update on workspaces for each row execute procedure set_updated_at();
create trigger projects_updated before update on projects for each row execute procedure set_updated_at();
create trigger assets_updated before update on assets for each row execute procedure set_updated_at();
create trigger subscriptions_updated before update on subscriptions for each row execute procedure set_updated_at();

alter publication supabase_realtime add table projects,project_operations,project_comments,chat_messages,notifications,meetings,meeting_messages,invitations,assets;
alter publication supabase_realtime add table app_records;

commit;
