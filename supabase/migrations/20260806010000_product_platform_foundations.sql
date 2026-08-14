begin;

create table if not exists structured_records (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  title text not null check(char_length(title) between 1 and 500),
  description text not null default '',
  status text not null default 'backlog' check(char_length(status) between 1 and 80),
  priority text not null default 'none' check(priority in ('none','low','medium','high','urgent')),
  assignee_id uuid references profiles(id) on delete set null,
  start_at timestamptz,
  due_at timestamptz,
  tags jsonb not null default '[]'::jsonb check(jsonb_typeof(tags)='array'),
  checklist jsonb not null default '[]'::jsonb check(jsonb_typeof(checklist)='array'),
  dependency_ids uuid[] not null default '{}',
  estimate_minutes integer check(estimate_minutes is null or estimate_minutes between 0 and 525600),
  custom_fields jsonb not null default '{}'::jsonb check(jsonb_typeof(custom_fields)='object'),
  attachment_ids uuid[] not null default '{}',
  linked_object_id text,
  sort_key numeric(30,12) not null default 0,
  version bigint not null default 1,
  created_by uuid not null references profiles(id),
  updated_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint structured_dates_valid check(start_at is null or due_at is null or start_at<=due_at)
);
create index if not exists structured_records_project_status_idx on structured_records(project_id,status,sort_key) where deleted_at is null;
create index if not exists structured_records_assignee_due_idx on structured_records(assignee_id,due_at) where deleted_at is null;
create unique index if not exists structured_records_linked_object_idx on structured_records(project_id,linked_object_id) where linked_object_id is not null and deleted_at is null;

create table if not exists structured_views (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade,
  name text not null check(char_length(name) between 1 and 160),
  view_type text not null check(view_type in ('canvas','kanban','table','timeline','calendar','workload')),
  filters jsonb not null default '{}'::jsonb, grouping jsonb not null default '{}'::jsonb,
  sort jsonb not null default '[]'::jsonb, field_config jsonb not null default '{}'::jsonb,
  is_shared boolean not null default false, created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists structured_views_project_idx on structured_views(project_id,updated_at desc);

create table if not exists automation_rules (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade, name text not null check(char_length(name) between 1 and 160),
  enabled boolean not null default false, trigger jsonb not null, conditions jsonb not null default '[]'::jsonb,
  actions jsonb not null, version integer not null default 1 check(version>0),
  creator_role text not null check(creator_role in ('owner','admin','editor')),
  max_runs_per_hour integer not null default 60 check(max_runs_per_hour between 1 and 10000),
  max_ai_cost_units integer not null default 0 check(max_ai_cost_units between 0 and 1000000),
  created_by uuid not null references profiles(id), updated_by uuid not null references profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists automation_rules_trigger_idx on automation_rules(project_id,((trigger->>'type'))) where enabled=true and deleted_at is null;

create table if not exists automation_runs (
  id uuid primary key default gen_random_uuid(), rule_id uuid not null references automation_rules(id) on delete cascade,
  rule_version integer not null, project_id uuid references projects(id) on delete cascade,
  trigger_event_id text not null, chain_id uuid not null, chain_depth integer not null default 0 check(chain_depth between 0 and 8),
  status text not null check(status in ('preview','queued','running','succeeded','failed','cancelled','blocked')),
  input jsonb not null default '{}'::jsonb, output jsonb not null default '{}'::jsonb, error jsonb,
  idempotency_key text not null unique, started_at timestamptz, finished_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists automation_runs_rule_created_idx on automation_runs(rule_id,created_at desc);

create table if not exists asset_extractions (
  id uuid primary key default gen_random_uuid(), asset_id uuid not null references assets(id) on delete cascade,
  project_id uuid references projects(id) on delete cascade,
  extraction_type text not null check(extraction_type in ('ocr','pdf_text','office_text','sheet_index','transcript','metadata','waveform','thumbnail','smart_tags')),
  status text not null check(status in ('queued','processing','ready','failed')),
  content jsonb not null default '{}'::jsonb, search_text text not null default '', citations jsonb not null default '[]'::jsonb,
  processor_version text not null, attempts integer not null default 0, checkpoint jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(asset_id,extraction_type,processor_version)
);
create index if not exists asset_extractions_project_idx on asset_extractions(project_id,extraction_type,status);
create index if not exists asset_extractions_search_idx on asset_extractions using gin(to_tsvector('simple',search_text));

create table if not exists asset_versions (
  id uuid primary key default gen_random_uuid(), asset_id uuid not null references assets(id) on delete cascade,
  version integer not null check(version>0), object_key text not null, size_bytes bigint not null check(size_bytes>=0),
  sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'), source_provider text, source_revision text,
  created_by uuid references profiles(id), created_at timestamptz not null default now(), unique(asset_id,version)
);

create table if not exists board_packages (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade,
  requested_by uuid not null references profiles(id), package_mode text not null check(package_mode in ('full','board','selection')),
  asset_mode text not null check(asset_mode in ('embedded','referenced','none')), object_ids text[] not null default '{}',
  status text not null check(status in ('queued','processing','ready','failed','expired')),
  schema_version integer not null default 1, manifest_sha256 text, object_key text, size_bytes bigint,
  password_protected boolean not null default false, expires_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists board_packages_project_created_idx on board_packages(project_id,created_at desc);

create table if not exists templates_v2 (
  id uuid primary key default gen_random_uuid(), workspace_id uuid references workspaces(id) on delete cascade,
  source_project_id uuid references projects(id) on delete set null, visibility text not null check(visibility in ('personal','workspace','team','community')),
  name text not null check(char_length(name) between 1 and 160), description text not null default '',
  category text not null default 'general', tags text[] not null default '{}', variables jsonb not null default '[]'::jsonb,
  manifest jsonb not null, preview_asset_id uuid references assets(id) on delete set null,
  author_id uuid not null references profiles(id), version integer not null default 1 check(version>0),
  moderation_status text not null default 'draft' check(moderation_status in ('draft','pending','approved','rejected')),
  install_count bigint not null default 0 check(install_count>=0), rating_sum bigint not null default 0, rating_count bigint not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists templates_v2_discovery_idx on templates_v2(visibility,moderation_status,category,updated_at desc) where deleted_at is null;

create table if not exists workshop_sessions (
  id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id) on delete cascade,
  facilitator_id uuid not null references profiles(id), phase text not null check(phase in ('lobby','private_ideas','revealed','voting','prioritising','recap','ended')),
  settings jsonb not null default '{}'::jsonb, round_ends_at timestamptz, created_at timestamptz not null default now(), ended_at timestamptz
);
create table if not exists workshop_ideas (
  id uuid primary key default gen_random_uuid(), session_id uuid not null references workshop_sessions(id) on delete cascade,
  author_id uuid references profiles(id) on delete set null, body text not null check(char_length(body) between 1 and 10000),
  revealed_at timestamptz, cluster_id uuid, created_at timestamptz not null default now()
);
create table if not exists workshop_votes (
  session_id uuid not null references workshop_sessions(id) on delete cascade, idea_id uuid not null references workshop_ideas(id) on delete cascade,
  voter_id uuid not null references profiles(id), weight integer not null default 1 check(weight between 1 and 10),
  created_at timestamptz not null default now(), primary key(session_id,idea_id,voter_id)
);

create table if not exists api_tokens (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null check(char_length(name) between 1 and 160), token_prefix text not null, token_hash text not null unique,
  scopes text[] not null default '{}', project_ids uuid[] not null default '{}', rate_limit_per_minute integer not null default 60 check(rate_limit_per_minute between 1 and 10000),
  created_by uuid not null references profiles(id), expires_at timestamptz, last_used_at timestamptz, revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists api_tokens_workspace_idx on api_tokens(workspace_id,created_at desc);

create table if not exists webhook_endpoints (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references workspaces(id) on delete cascade,
  name text not null check(char_length(name) between 1 and 160), url text not null, event_types text[] not null,
  secret_ciphertext bytea not null, key_version integer not null default 1, enabled boolean not null default true,
  created_by uuid not null references profiles(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), revoked_at timestamptz
);
create table if not exists webhook_deliveries (
  id uuid primary key default gen_random_uuid(), endpoint_id uuid not null references webhook_endpoints(id) on delete cascade,
  event_id text not null, event_type text not null, attempt integer not null default 1,
  status text not null check(status in ('queued','sending','delivered','failed','cancelled')),
  response_status integer, response_excerpt text, next_attempt_at timestamptz, created_at timestamptz not null default now(), delivered_at timestamptz,
  unique(endpoint_id,event_id,attempt)
);

alter table structured_records enable row level security;
alter table structured_views enable row level security;
alter table automation_rules enable row level security;
alter table automation_runs enable row level security;
alter table asset_extractions enable row level security;
alter table asset_versions enable row level security;
alter table board_packages enable row level security;
alter table templates_v2 enable row level security;
alter table workshop_sessions enable row level security;
alter table workshop_ideas enable row level security;
alter table workshop_votes enable row level security;
alter table api_tokens enable row level security;
alter table webhook_endpoints enable row level security;
alter table webhook_deliveries enable row level security;

create policy structured_records_read on structured_records for select using(has_project_role(project_id,'viewer'));
create policy structured_records_write on structured_records for all using(has_project_role(project_id,'editor')) with check(has_project_role(project_id,'editor'));
create policy structured_views_read on structured_views for select using(has_project_role(project_id,'viewer'));
create policy structured_views_write on structured_views for all using(has_project_role(project_id,'editor')) with check(has_project_role(project_id,'editor'));
create policy automation_rules_admin on automation_rules for all using(project_id is not null and has_project_role(project_id,'admin')) with check(project_id is not null and has_project_role(project_id,'admin'));
create policy automation_runs_admin on automation_runs for select using(project_id is not null and has_project_role(project_id,'admin'));
create policy asset_extractions_private on asset_extractions for select using(project_id is not null and has_project_role(project_id,'viewer'));
create policy asset_versions_private on asset_versions for select using(exists(select 1 from assets a where a.id=asset_id and a.project_id is not null and has_project_role(a.project_id,'viewer')));
create policy board_packages_private on board_packages for select using(has_project_role(project_id,'viewer'));
create policy board_packages_write on board_packages for all using(has_project_role(project_id,'editor')) with check(has_project_role(project_id,'editor'));
create policy templates_personal_read on templates_v2 for select using(author_id=auth.uid() or (visibility='community' and moderation_status='approved') or (workspace_id is not null and workspace_role(workspace_id) is not null));
create policy templates_author_write on templates_v2 for all using(author_id=auth.uid() or (workspace_id is not null and workspace_role(workspace_id) in ('owner','admin'))) with check(author_id=auth.uid() or (workspace_id is not null and workspace_role(workspace_id) in ('owner','admin')));
create policy workshop_sessions_read on workshop_sessions for select using(has_project_role(project_id,'viewer'));
create policy workshop_sessions_write on workshop_sessions for all using(has_project_role(project_id,'editor')) with check(has_project_role(project_id,'editor'));
create policy workshop_ideas_read on workshop_ideas for select using(exists(select 1 from workshop_sessions s where s.id=session_id and has_project_role(s.project_id,'viewer') and (s.phase<>'private_ideas' or author_id=auth.uid() or s.facilitator_id=auth.uid())));
create policy workshop_ideas_write on workshop_ideas for all using(exists(select 1 from workshop_sessions s where s.id=session_id and has_project_role(s.project_id,'commenter'))) with check(exists(select 1 from workshop_sessions s where s.id=session_id and has_project_role(s.project_id,'commenter')));
create policy workshop_votes_own on workshop_votes for all using(voter_id=auth.uid() and exists(select 1 from workshop_sessions s where s.id=session_id and has_project_role(s.project_id,'commenter'))) with check(voter_id=auth.uid() and exists(select 1 from workshop_sessions s where s.id=session_id and has_project_role(s.project_id,'commenter')));
create policy api_tokens_admin on api_tokens for all using(workspace_role(workspace_id) in ('owner','admin')) with check(workspace_role(workspace_id) in ('owner','admin'));
create policy webhook_endpoints_admin on webhook_endpoints for all using(workspace_role(workspace_id) in ('owner','admin')) with check(workspace_role(workspace_id) in ('owner','admin'));
create policy webhook_deliveries_admin on webhook_deliveries for select using(exists(select 1 from webhook_endpoints e where e.id=endpoint_id and workspace_role(e.workspace_id) in ('owner','admin')));

insert into schema_migrations(version,name) values('20260806010000','product_platform_foundations') on conflict(version) do nothing;
commit;
