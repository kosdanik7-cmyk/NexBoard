begin;

-- Entitlements must exist before the auth trigger creates a user's first
-- workspace. Keeping these rows in a migration makes production provisioning
-- deterministic; production deployments do not automatically run seed.sql.
insert into plan_entitlements(plan_id,name,entitlements) values
('free','Free','{"storage_bytes":1073741824,"max_file_bytes":52428800,"max_image_bytes":26214400,"max_pdf_bytes":52428800,"max_video_bytes":104857600,"max_audio_bytes":52428800,"max_concurrent_uploads":2,"project_limit":3,"collaborator_limit":3,"version_retention_days":7,"ai_image_generation":false,"ai_monthly_requests":25,"export_resolution":"standard","realtime_collaboration":true}'),
('pro','Pro','{"storage_bytes":53687091200,"max_file_bytes":1073741824,"max_image_bytes":104857600,"max_pdf_bytes":524288000,"max_video_bytes":2147483648,"max_audio_bytes":536870912,"max_concurrent_uploads":6,"project_limit":100,"collaborator_limit":25,"version_retention_days":90,"ai_image_generation":true,"ai_monthly_requests":1000,"export_resolution":"high","realtime_collaboration":true}'),
('ultra','Ultra','{"storage_bytes":536870912000,"max_file_bytes":5368709120,"max_image_bytes":524288000,"max_pdf_bytes":2147483648,"max_video_bytes":10737418240,"max_audio_bytes":2147483648,"max_concurrent_uploads":12,"project_limit":1000,"collaborator_limit":250,"version_retention_days":365,"ai_image_generation":true,"ai_monthly_requests":10000,"export_resolution":"ultra","realtime_collaboration":true}'),
('enterprise','Enterprise','{"storage_bytes":2199023255552,"max_file_bytes":10737418240,"max_image_bytes":1073741824,"max_pdf_bytes":5368709120,"max_video_bytes":21474836480,"max_audio_bytes":5368709120,"max_concurrent_uploads":30,"project_limit":0,"collaborator_limit":0,"version_retention_days":2555,"ai_image_generation":true,"ai_monthly_requests":0,"export_resolution":"ultra","realtime_collaboration":true}')
on conflict(plan_id) do update set name=excluded.name,entitlements=excluded.entitlements,updated_at=now();

create or replace function provision_new_user() returns trigger
language plpgsql security definer set search_path=public,auth as $$
declare
  new_workspace_id uuid := gen_random_uuid();
  identity_email citext;
  display_name text;
  workspace_name text;
begin
  identity_email := nullif(lower(trim(coalesce(new.email,new.raw_user_meta_data->>'email',''))),'')::citext;
  if identity_email is null then
    raise exception 'A verified email address is required to create a NexBoard account' using errcode='23502';
  end if;

  display_name := left(coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'),''),
    nullif(trim(new.raw_user_meta_data->>'name'),''),
    split_part(identity_email::text,'@',1),
    'NexBoard user'
  ),160);

  insert into profiles(id,email,full_name)
  values(new.id,identity_email,display_name)
  on conflict(id) do update set
    email=excluded.email,
    full_name=case when profiles.full_name='' then excluded.full_name else profiles.full_name end,
    updated_at=now();

  if not exists(select 1 from workspace_members where user_id=new.id and status='active') then
    workspace_name := left(display_name || '''s Workspace',120);
    insert into workspaces(id,name,slug,owner_id,plan_id)
    values(new_workspace_id,workspace_name,'workspace-' || replace(new_workspace_id::text,'-',''),new.id,'free');
    insert into workspace_members(workspace_id,user_id,role,status,joined_at)
    values(new_workspace_id,new.id,'owner','active',now())
    on conflict(workspace_id,user_id) do update set role='owner',status='active',joined_at=coalesce(workspace_members.joined_at,now());
    update profiles set default_workspace_id=new_workspace_id where id=new.id and default_workspace_id is null;
  end if;

  return new;
end $$;

drop trigger if exists auth_user_provisioned on auth.users;
create trigger auth_user_provisioned after insert or update of email,raw_user_meta_data on auth.users
for each row execute procedure provision_new_user();

-- Security-definer helpers are for RLS evaluation, not anonymous RPC calls.
revoke all on function provision_new_user() from public,anon,authenticated;
revoke all on function workspace_role(uuid,uuid) from public,anon;
revoke all on function effective_project_role(uuid,uuid) from public,anon;
revoke all on function has_project_role(uuid,text,uuid) from public,anon;
revoke all on function is_platform_admin(uuid) from public,anon;
revoke all on function validate_profile_references() from public,anon,authenticated;
revoke all on function set_updated_at() from public,anon,authenticated;
grant execute on function workspace_role(uuid,uuid),effective_project_role(uuid,uuid),has_project_role(uuid,text,uuid),is_platform_admin(uuid) to authenticated,service_role;

create index if not exists profiles_last_seen_idx on profiles(last_seen_at desc) where status='active';
create index if not exists workspace_members_user_active_idx on workspace_members(user_id,workspace_id) where status='active';
create index if not exists project_members_user_active_idx on project_members(user_id,project_id) where status='active';

insert into schema_migrations(version,name) values('202608020003','auth_database_hardening') on conflict(version) do nothing;

commit;
