begin;

create or replace function provision_new_user() returns trigger
language plpgsql security definer set search_path=public,auth as $$
declare
  new_workspace_id uuid := gen_random_uuid();
  identity_email citext;
  display_name text;
  workspace_name text;
begin
  -- Email/password identities are provisioned after verification. OAuth
  -- identities arrive confirmed and are provisioned in the insert transaction.
  if new.email_confirmed_at is null then return new; end if;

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
create trigger auth_user_provisioned after insert or update of email,raw_user_meta_data,email_confirmed_at on auth.users
for each row execute procedure provision_new_user();

revoke all on function provision_new_user() from public,anon,authenticated;
insert into schema_migrations(version,name) values('202608020004','verified_identity_provisioning') on conflict(version) do nothing;

commit;
