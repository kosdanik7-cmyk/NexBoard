-- Separate Google Calendar consent, durable incremental cursors, provider event
-- identity, loop prevention, and lossless conflict capture. Server API only.
create table if not exists google_calendar_bindings (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references integration_connections(id) on delete cascade,
  project_id uuid not null references projects(id) on delete cascade,
  calendar_id text not null,
  calendar_name text,
  calendar_time_zone text,
  sync_token text,
  full_sync_completed_at timestamptz,
  last_synced_at timestamptz,
  enabled boolean not null default true,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(connection_id,project_id,calendar_id)
);

create table if not exists google_calendar_event_links (
  id uuid primary key default gen_random_uuid(),
  binding_id uuid not null references google_calendar_bindings(id) on delete cascade,
  record_id uuid not null references structured_records(id) on delete cascade,
  google_event_id text not null,
  google_etag text,
  google_updated_at timestamptz,
  local_pushed_at timestamptz,
  mutation_fingerprint text,
  remote_deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(binding_id,record_id),
  unique(binding_id,google_event_id)
);

create table if not exists google_calendar_conflicts (
  id uuid primary key default gen_random_uuid(),
  binding_id uuid not null references google_calendar_bindings(id) on delete cascade,
  event_link_id uuid references google_calendar_event_links(id) on delete cascade,
  record_id uuid references structured_records(id) on delete cascade,
  google_event_id text not null,
  local_snapshot jsonb not null,
  remote_snapshot jsonb not null,
  status text not null default 'unresolved' check(status in ('unresolved','keep_local','keep_google','merged')),
  resolved_by uuid references profiles(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists google_calendar_bindings_project_idx on google_calendar_bindings(project_id) where enabled;
create index if not exists google_calendar_links_record_idx on google_calendar_event_links(record_id);
create index if not exists google_calendar_conflicts_open_idx on google_calendar_conflicts(binding_id,created_at desc) where status='unresolved';

alter table google_calendar_bindings enable row level security;
alter table google_calendar_event_links enable row level security;
alter table google_calendar_conflicts enable row level security;
revoke all on google_calendar_bindings,google_calendar_event_links,google_calendar_conflicts from anon,authenticated;

comment on table google_calendar_bindings is 'Server-only Google Calendar selection and incremental sync cursor.';
comment on table google_calendar_event_links is 'Stable provider identity and mutation fingerprint used for loop prevention.';
comment on table google_calendar_conflicts is 'Lossless local and Google snapshots requiring explicit user resolution.';
