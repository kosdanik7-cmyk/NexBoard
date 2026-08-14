-- Project ownership, visibility, and revocable guest sharing.
-- This migration is intentionally rerunnable in development restores; every
-- destructive replacement below is scoped to a named policy/function.

alter table workspaces
  add column if not exists default_project_role text not null default 'editor';

do $$ begin
  alter table workspaces add constraint workspaces_default_project_role_check
    check(default_project_role in ('editor','commenter','viewer'));
exception when duplicate_object then null; end $$;

alter table projects
  add column if not exists visibility text not null default 'workspace',
  add column if not exists previous_visibility text,
  add column if not exists visibility_updated_at timestamptz not null default now();

do $$ begin
  alter table projects add constraint projects_visibility_check
    check(visibility in ('workspace','private','public_link'));
exception when duplicate_object then null; end $$;

do $$ begin
  alter table projects add constraint projects_previous_visibility_check
    check(previous_visibility is null or previous_visibility in ('workspace','private'));
exception when duplicate_object then null; end $$;

update projects
set visibility=case when public_share_enabled then 'public_link' else 'workspace' end,
    previous_visibility=case when public_share_enabled then 'workspace' else null end
where visibility is null or (public_share_enabled and visibility<>'public_link');

-- Repair the legacy invariant before enforcing it. A project's owner_id is the
-- canonical owner. Any conflicting active owner row becomes an administrator.
update project_members pm
set role='admin',updated_at=now()
from projects p
where p.id=pm.project_id and pm.role='owner' and pm.user_id<>p.owner_id;

insert into project_members(project_id,user_id,role,status,created_at,updated_at)
select p.id,p.owner_id,'owner','active',p.created_at,now()
from projects p
on conflict(project_id,user_id) do update
set role='owner',status='active',updated_at=now();

create unique index if not exists project_members_one_active_owner_idx
  on project_members(project_id) where role='owner' and status='active';

create or replace function sync_project_owner_membership() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if tg_op='UPDATE' and old.owner_id is distinct from new.owner_id then
    update project_members set role='admin',updated_at=now()
      where project_id=new.id and user_id=old.owner_id and role='owner';
  end if;
  insert into project_members(project_id,user_id,role,status,created_at,updated_at)
    values(new.id,new.owner_id,'owner','active',now(),now())
    on conflict(project_id,user_id) do update
      set role='owner',status='active',updated_at=now();
  return new;
end $$;

drop trigger if exists projects_sync_owner_membership on projects;
create trigger projects_sync_owner_membership
  after insert or update of owner_id on projects
  for each row execute function sync_project_owner_membership();

create or replace function enforce_project_owner_member() returns trigger
language plpgsql security definer set search_path=public as $$
declare canonical_owner uuid;
begin
  if tg_op='DELETE' then
    select owner_id into canonical_owner from projects where id=old.project_id;
    if old.user_id=canonical_owner and old.role='owner' and old.status='active' then
      raise exception using errcode='23514',message='The canonical project owner membership cannot be removed.';
    end if;
    return old;
  end if;
  select owner_id into canonical_owner from projects where id=new.project_id;
  if new.role='owner' and new.user_id<>canonical_owner then
    raise exception using errcode='23514',message='Only projects.owner_id may hold the project owner role.';
  end if;
  if new.user_id=canonical_owner and (new.role<>'owner' or new.status<>'active') then
    raise exception using errcode='23514',message='The canonical project owner must remain an active owner.';
  end if;
  return new;
end $$;

drop trigger if exists project_members_enforce_owner on project_members;
create trigger project_members_enforce_owner
  before insert or update or delete on project_members
  for each row execute function enforce_project_owner_member();

-- Explicit project membership wins over inherited workspace access. Owners and
-- workspace administrators inherit admin on workspace-visible projects; other
-- workspace members inherit the configured default role.
create or replace function effective_project_role(target_project uuid, target_user uuid default auth.uid()) returns text
language sql stable security definer set search_path=public as $$
  select case
    when p.owner_id=target_user then 'owner'
    when pm.user_id is not null then pm.role
    when p.visibility='workspace' and wm.user_id is not null then
      case when wm.role in ('owner','admin') then 'admin' else w.default_project_role end
    else null
  end
  from projects p
  join workspaces w on w.id=p.workspace_id and w.deleted_at is null
  left join project_members pm on pm.project_id=p.id and pm.user_id=target_user and pm.status='active'
  left join workspace_members wm on wm.workspace_id=p.workspace_id and wm.user_id=target_user and wm.status='active'
  where p.id=target_project and p.deleted_at is null
  limit 1
$$;

create table if not exists project_shares (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references projects(id) on delete cascade,
  token_hash text not null unique,
  token_ciphertext text not null,
  enabled boolean not null default true,
  permission text not null default 'view' check(permission in ('view','comment','review','approval')),
  access_version bigint not null default 1 check(access_version>0),
  code_hash text,
  code_salt text,
  code_ciphertext text,
  code_regenerated_at timestamptz,
  expires_at timestamptz,
  visitor_limit integer check(visitor_limit is null or visitor_limit>0),
  visit_count integer not null default 0 check(visit_count>=0),
  allowed_email_domains text[] not null default '{}',
  request_guest_identity boolean not null default false,
  disclose_title_before_auth boolean not null default false,
  allow_download boolean not null default false,
  allow_copy boolean not null default false,
  allow_print boolean not null default false,
  presentation_only boolean not null default false,
  contact_owner_message text not null default '',
  portal_branding jsonb not null default '{}',
  review_settings jsonb not null default '{}',
  created_by uuid not null references profiles(id),
  updated_by uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index if not exists project_shares_active_idx on project_shares(project_id,enabled,expires_at);

create table if not exists guest_access_grants (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references project_shares(id) on delete cascade,
  grant_token_hash text not null unique,
  access_version bigint not null,
  permission text not null check(permission in ('view','comment','review','approval')),
  guest_name text,
  guest_email citext,
  ip_hash text,
  user_agent_hash text,
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists guest_grants_validation_idx
  on guest_access_grants(grant_token_hash,share_id,access_version,expires_at) where revoked_at is null;

create table if not exists share_access_attempts (
  id bigint generated always as identity primary key,
  share_id uuid references project_shares(id) on delete cascade,
  ip_hash text not null,
  succeeded boolean not null,
  created_at timestamptz not null default now()
);
create index if not exists share_attempts_cooldown_idx on share_access_attempts(share_id,ip_hash,created_at desc);

create table if not exists guest_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  share_id uuid not null references project_shares(id) on delete cascade,
  grant_id uuid not null references guest_access_grants(id) on delete cascade,
  review_version bigint not null default 1,
  status text not null default 'pending' check(status in ('pending','changes_requested','approved','rejected','superseded')),
  message text not null default '' check(length(message)<=10000),
  checklist jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(project_id,grant_id,review_version)
);

create table if not exists guest_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  share_id uuid not null references project_shares(id) on delete cascade,
  grant_id uuid not null references guest_access_grants(id) on delete cascade,
  object_id text,
  parent_id uuid references guest_comments(id) on delete cascade,
  body text not null check(length(body) between 1 and 10000),
  position jsonb not null default '{}',
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists guest_comments_project_idx on guest_comments(project_id,created_at) where deleted_at is null;

-- Convert legacy public links without retaining a readable token in project
-- responses. Existing URLs continue to resolve through the SHA-256 lookup.
insert into project_shares(project_id,token_hash,token_ciphertext,enabled,permission,created_by,updated_by)
select p.id,encode(digest(p.public_share_id,'sha256'),'hex'),'',p.public_share_enabled,'view',p.owner_id,p.owner_id
from projects p
where p.public_share_enabled and p.public_share_id is not null
on conflict(project_id) do nothing;

update projects set public_share_id=null where public_share_id is not null;

-- Private-project resources inherit the corrected effective role. Unscoped
-- workspace-library assets remain discoverable only to active members.
drop policy if exists assets_read on assets;
create policy assets_read on assets for select using(
  owner_id=auth.uid()
  or (project_id is not null and has_project_role(project_id,'viewer'))
  or exists(select 1 from asset_references ar where ar.asset_id=assets.id and ar.project_id is not null and has_project_role(ar.project_id,'viewer'))
  or (project_id is null and not exists(select 1 from asset_references ar where ar.asset_id=assets.id and ar.project_id is not null) and workspace_role(workspace_id) is not null)
);

drop policy if exists pdf_text_read on pdf_document_text;
create policy pdf_text_read on pdf_document_text for select using(
  exists(select 1 from assets a where a.id=asset_id and (
    a.owner_id=auth.uid()
    or (a.project_id is not null and has_project_role(a.project_id,'viewer'))
    or exists(select 1 from asset_references ar where ar.asset_id=a.id and ar.project_id is not null and has_project_role(ar.project_id,'viewer'))
  ))
);

alter table project_shares enable row level security;
alter table guest_access_grants enable row level security;
alter table share_access_attempts enable row level security;
alter table guest_reviews enable row level security;
alter table guest_comments enable row level security;
revoke all on project_shares,guest_access_grants,share_access_attempts,guest_reviews,guest_comments from anon,authenticated;
revoke all on function sync_project_owner_membership(),enforce_project_owner_member() from public,anon,authenticated;
revoke all on function effective_project_role(uuid,uuid) from public,anon;
grant execute on function effective_project_role(uuid,uuid) to authenticated,service_role;

insert into schema_migrations(version,name)
values('20260805021451','project_visibility_secure_sharing')
on conflict(version) do nothing;
