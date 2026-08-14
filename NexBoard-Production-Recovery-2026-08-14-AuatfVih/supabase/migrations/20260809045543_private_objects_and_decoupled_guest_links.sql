begin;

alter table canvas_objects add column if not exists private_to_user_id uuid references profiles(id) on delete set null;
alter table project_operations add column if not exists visibility_user_id uuid references profiles(id) on delete set null;
create index if not exists canvas_objects_private_visibility_idx on canvas_objects(project_id,private_to_user_id) where deleted_at is null;
create index if not exists project_operations_private_visibility_idx on project_operations(project_id,result_revision,visibility_user_id) where status='applied';

-- Public guest links are an access capability, not a project visibility mode.
-- Existing linked projects return to their last authenticated visibility while
-- the project_shares record remains active and independently revocable.
update projects p set
  visibility=case when p.previous_visibility in ('workspace','private') then p.previous_visibility else 'private' end,
  previous_visibility=null,
  visibility_updated_at=now(),
  updated_at=now()
where p.visibility='public_link' and exists(
  select 1 from project_shares s where s.project_id=p.id and s.enabled=true and s.revoked_at is null
);

drop policy if exists canvas_objects_read on canvas_objects;
create policy canvas_objects_read on canvas_objects for select
  using(has_project_role(project_id,'viewer') and (private_to_user_id is null or private_to_user_id=auth.uid()));
drop policy if exists operations_read on project_operations;
create policy operations_read on project_operations for select
  using(has_project_role(project_id,'viewer') and (visibility_user_id is null or visibility_user_id=auth.uid()));

insert into feature_flags(key,enabled,rules) values
('decoupled_guest_links',true,'{"projectVisibilityIndependent":true}'),
('private_canvas_objects',true,'{"scope":"actor-only","serverFiltered":true}')
on conflict(key) do update set enabled=excluded.enabled,rules=excluded.rules,updated_at=now();

insert into schema_migrations(version,name) values('20260809045543','private_objects_and_decoupled_guest_links') on conflict(version) do nothing;

commit;
