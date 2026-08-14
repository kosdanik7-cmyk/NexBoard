alter table meetings add column if not exists host_last_seen timestamptz;
alter table meetings add column if not exists access_version bigint not null default 1;
alter table meetings add column if not exists presenter_state jsonb not null default '{}';
create unique index if not exists meetings_one_active_per_project_idx on meetings(project_id) where status='active';

create table if not exists meeting_participants (
  id uuid primary key default gen_random_uuid(), meeting_id uuid not null references meetings(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade, joined_at timestamptz not null default now(),
  left_at timestamptz, last_seen_at timestamptz not null default now(), hand_raised boolean not null default false,
  follow_presenter boolean not null default true, role_at_join text not null default 'viewer', metadata jsonb not null default '{}',
  unique(meeting_id,user_id)
);
create index if not exists meeting_participants_live_idx on meeting_participants(meeting_id,last_seen_at desc) where left_at is null;

create table if not exists meeting_notes (
  id uuid primary key default gen_random_uuid(), meeting_id uuid not null references meetings(id) on delete cascade,
  author_id uuid not null references profiles(id) on delete cascade, note_kind text not null check(note_kind in ('personal','shared')),
  body text not null default '', decisions text not null default '', action_items text not null default '',
  bookmarks jsonb not null default '[]', created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(meeting_id,author_id,note_kind)
);

create table if not exists meeting_questions (
  id uuid primary key default gen_random_uuid(), meeting_id uuid not null references meetings(id) on delete cascade,
  author_id uuid not null references profiles(id), body text not null check(length(body)<=10000), upvoter_ids uuid[] not null default '{}',
  answered_at timestamptz, answered_by uuid references profiles(id), created_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists meeting_questions_live_idx on meeting_questions(meeting_id,created_at) where deleted_at is null;

create table if not exists meeting_recordings (
  id uuid primary key default gen_random_uuid(), meeting_id uuid not null references meetings(id) on delete cascade,
  asset_id uuid references assets(id) on delete set null, created_by uuid not null references profiles(id), recording_kind text not null default 'screen',
  status text not null check(status in ('uploading','processing','ready','failed','deleted')), duration_seconds numeric,
  audio_tracks jsonb not null default '[]', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists meeting_transcript_segments (
  id uuid primary key default gen_random_uuid(), meeting_id uuid not null references meetings(id) on delete cascade,
  recording_id uuid references meeting_recordings(id) on delete cascade, speaker_id uuid references profiles(id),
  sequence integer not null, start_ms bigint not null, end_ms bigint not null, body text not null, final boolean not null default true,
  created_at timestamptz not null default now(), unique(meeting_id,recording_id,sequence)
);

create table if not exists meeting_summaries (
  id uuid primary key default gen_random_uuid(), meeting_id uuid not null references meetings(id) on delete cascade,
  requested_by uuid not null references profiles(id), status text not null check(status in ('queued','processing','ready','failed')),
  source_manifest jsonb not null default '{}', summary jsonb not null default '{}', error_code text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

alter table meeting_participants enable row level security;
alter table meeting_notes enable row level security;
alter table meeting_questions enable row level security;
alter table meeting_recordings enable row level security;
alter table meeting_transcript_segments enable row level security;
alter table meeting_summaries enable row level security;

drop policy if exists meeting_participants_read on meeting_participants;
create policy meeting_participants_read on meeting_participants for select using(exists(select 1 from meetings m where m.id=meeting_id and has_project_role(m.project_id,'viewer')));
drop policy if exists meeting_notes_read_own_or_shared on meeting_notes;
create policy meeting_notes_read_own_or_shared on meeting_notes for select using(author_id=auth.uid() or (note_kind='shared' and exists(select 1 from meetings m where m.id=meeting_id and has_project_role(m.project_id,'viewer'))));
drop policy if exists meeting_questions_read on meeting_questions;
create policy meeting_questions_read on meeting_questions for select using(exists(select 1 from meetings m where m.id=meeting_id and has_project_role(m.project_id,'viewer')));
drop policy if exists meeting_recordings_read on meeting_recordings;
create policy meeting_recordings_read on meeting_recordings for select using(exists(select 1 from meetings m where m.id=meeting_id and has_project_role(m.project_id,'viewer')));
drop policy if exists meeting_transcripts_read on meeting_transcript_segments;
create policy meeting_transcripts_read on meeting_transcript_segments for select using(exists(select 1 from meetings m where m.id=meeting_id and has_project_role(m.project_id,'viewer')));
drop policy if exists meeting_summaries_read on meeting_summaries;
create policy meeting_summaries_read on meeting_summaries for select using(exists(select 1 from meetings m where m.id=meeting_id and has_project_role(m.project_id,'viewer')));

do $$ begin
  alter publication supabase_realtime add table meeting_participants,meeting_notes,meeting_questions,meeting_recordings,meeting_summaries;
exception when duplicate_object then null;
end $$;
