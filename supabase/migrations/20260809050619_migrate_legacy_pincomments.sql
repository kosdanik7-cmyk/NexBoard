-- Consolidate the legacy canvas pin object into the first-class comment model.
-- The insert and tombstone are one migration transaction, so a pin can never
-- exist in both systems after this migration completes.
insert into project_comments(project_id,object_id,author_id,body,position,resolved,created_at,updated_at)
select
  o.project_id,
  null,
  coalesce(o.created_by,o.updated_by,p.owner_id),
  left(coalesce(nullif(o.data->>'text',''),nullif(o.data->>'body',''),'Imported comment'),10000),
  jsonb_build_object(
    'anchorKind','canvas',
    'worldX',case when jsonb_typeof(o.data->'canvasX')='number' then o.data->'canvasX' else to_jsonb(o.x) end,
    'worldY',case when jsonb_typeof(o.data->'canvasY')='number' then o.data->'canvasY' else to_jsonb(o.y) end
  ),
  case when lower(coalesce(o.data->>'resolved','false'))='true' then true else false end,
  o.created_at,
  o.updated_at
from canvas_objects o
join projects p on p.id=o.project_id
where o.type='pincomment' and o.deleted_at is null;

update canvas_objects
set deleted_at=now(),updated_at=now(),data=data||'{"migratedToProjectComments":true}'::jsonb
where type='pincomment' and deleted_at is null;

alter table project_comments add column if not exists visibility_user_id uuid references profiles(id) on delete set null;
update project_comments c
set visibility_user_id=o.private_to_user_id
from canvas_objects o
where o.project_id=c.project_id and o.id=c.object_id and o.private_to_user_id is not null and c.visibility_user_id is null;
create index if not exists project_comments_visibility_idx on project_comments(project_id,visibility_user_id,created_at) where deleted_at is null;
drop policy if exists comments_read on project_comments;
create policy comments_read on project_comments for select
using(has_project_role(project_id,'viewer') and deleted_at is null and (visibility_user_id is null or visibility_user_id=auth.uid()));

insert into feature_flags(key,enabled,rules)
values('comments.single_model',true,'{"description":"Legacy pin comments have been migrated to project_comments.","rolloutPercent":100}')
on conflict(key) do update set enabled=true,rules=excluded.rules,updated_at=now();
