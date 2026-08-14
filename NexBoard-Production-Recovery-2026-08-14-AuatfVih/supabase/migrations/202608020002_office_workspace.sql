begin;

create table office_files (
  asset_id uuid primary key references assets(id) on delete cascade,
  workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid references projects(id) on delete set null,
  office_kind text not null check(office_kind in ('document','spreadsheet','presentation')),
  current_revision integer not null default 1 check(current_revision>0),
  source_provider text not null default 'upload', source_file_id text, source_account_id text,
  source_modified_at timestamptz, source_url text, last_imported_at timestamptz,
  source_link_state text not null default 'copy' check(source_link_state in ('copy','linked','source_updated','conflict','disconnected')),
  page_count integer, sheet_count integer, slide_count integer,
  current_page integer not null default 1, status text not null default 'processing' check(status in ('processing','ready','failed','conflict','quarantined')),
  import_warnings jsonb not null default '[]', metadata jsonb not null default '{}',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index office_files_project_idx on office_files(project_id,updated_at desc) where project_id is not null;
create index office_files_source_idx on office_files(source_provider,source_file_id) where source_file_id is not null;

create table office_file_revisions (
  id uuid primary key default gen_random_uuid(), asset_id uuid not null references office_files(asset_id) on delete cascade,
  revision integer not null check(revision>0), object_key text not null, mime_type text not null, size_bytes bigint not null check(size_bytes>=0),
  sha256 text, author_id uuid references profiles(id) on delete set null,
  source text not null check(source in ('upload','editor','google_drive','restore','migration')),
  source_revision text, change_summary text, callback_id text,
  metadata jsonb not null default '{}', created_at timestamptz not null default now(),
  unique(asset_id,revision), unique(callback_id)
);
create index office_revisions_asset_idx on office_file_revisions(asset_id,revision desc);

create table office_editor_sessions (
  id uuid primary key default gen_random_uuid(), asset_id uuid not null references office_files(asset_id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade, document_key text not null,
  mode text not null check(mode in ('view','comment','edit')), permission_role text not null,
  created_at timestamptz not null default now(), expires_at timestamptz not null, closed_at timestamptz,
  unique(document_key,user_id)
);
create index office_sessions_active_idx on office_editor_sessions(asset_id,expires_at) where closed_at is null;

create table office_links (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade,
  source_asset_id uuid not null references office_files(asset_id) on delete cascade, source_revision integer not null,
  source_locator jsonb not null default '{}', target_object_id text not null, link_type text not null,
  created_by uuid not null references profiles(id), last_refreshed_at timestamptz, created_at timestamptz not null default now(),
  unique(project_id,source_asset_id,target_object_id,link_type)
);

create table office_collections (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade,
  frame_object_id text not null, title text not null, asset_ids uuid[] not null default '{}', metadata jsonb not null default '{}',
  created_by uuid not null references profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(project_id,frame_object_id)
);

create table office_templates (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null, description text not null default '', source_asset_id uuid not null references office_files(asset_id),
  canvas_layout jsonb not null default '{}', related_structure jsonb not null default '{}', is_public boolean not null default false,
  created_by uuid not null references profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table office_automations (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade,
  asset_id uuid not null references office_files(asset_id) on delete cascade, name text not null, rule jsonb not null,
  enabled boolean not null default false, last_run_at timestamptz, created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table office_automation_runs (
  id uuid primary key default gen_random_uuid(), automation_id uuid not null references office_automations(id) on delete cascade,
  status text not null check(status in ('running','completed','failed','reverted','skipped')), input_revision integer,
  actions jsonb not null default '[]', error text, started_at timestamptz not null default now(), completed_at timestamptz
);

alter table office_files enable row level security;
alter table office_file_revisions enable row level security;
alter table office_editor_sessions enable row level security;
alter table office_links enable row level security;
alter table office_collections enable row level security;
alter table office_templates enable row level security;
alter table office_automations enable row level security;
alter table office_automation_runs enable row level security;

create policy office_files_read on office_files for select using(
  (project_id is not null and has_project_role(project_id,'viewer')) or workspace_role(workspace_id) is not null
);
create policy office_revisions_read on office_file_revisions for select using(
  exists(select 1 from office_files f where f.asset_id=office_file_revisions.asset_id and ((f.project_id is not null and has_project_role(f.project_id,'viewer')) or workspace_role(f.workspace_id) is not null))
);
create policy office_sessions_self on office_editor_sessions for select using(user_id=auth.uid());
create policy office_links_read on office_links for select using(has_project_role(project_id,'viewer'));
create policy office_collections_read on office_collections for select using(has_project_role(project_id,'viewer'));
create policy office_templates_read on office_templates for select using(workspace_role(workspace_id) is not null and (not is_public or is_public));
create policy office_automations_read on office_automations for select using(has_project_role(project_id,'viewer'));
create policy office_automation_runs_read on office_automation_runs for select using(exists(select 1 from office_automations a where a.id=automation_id and has_project_role(a.project_id,'viewer')));

revoke insert,update,delete on office_files,office_file_revisions,office_editor_sessions,office_links,office_collections,office_templates,office_automations,office_automation_runs from anon,authenticated;

create trigger office_files_updated before update on office_files for each row execute procedure set_updated_at();
create trigger office_collections_updated before update on office_collections for each row execute procedure set_updated_at();
create trigger office_templates_updated before update on office_templates for each row execute procedure set_updated_at();
create trigger office_automations_updated before update on office_automations for each row execute procedure set_updated_at();

insert into schema_migrations(version,name) values('202608020002','office_workspace') on conflict(version) do nothing;

commit;
