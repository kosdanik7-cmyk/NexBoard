-- First-class comment threads and explicit canvas/object anchors.
alter table project_comments add column if not exists parent_id uuid references project_comments(id) on delete cascade;

update project_comments
set position = case
  when object_id is not null then jsonb_build_object(
    'anchorKind','object','localX',1,'localY',0,
    'lastWorldX',coalesce((position->>'x')::numeric,0),
    'lastWorldY',coalesce((position->>'y')::numeric,0)
  )
  else jsonb_build_object(
    'anchorKind','canvas',
    'worldX',coalesce((position->>'x')::numeric,0),
    'worldY',coalesce((position->>'y')::numeric,0)
  )
end
where not (position ? 'anchorKind');

alter table project_comments drop constraint if exists project_comments_anchor_check;
alter table project_comments add constraint project_comments_anchor_check check (
  (object_id is null and position->>'anchorKind'='canvas')
  or (object_id is not null and position->>'anchorKind'='object')
);

create index if not exists project_comments_parent_idx on project_comments(parent_id,created_at) where deleted_at is null;
create index if not exists project_comments_object_idx on project_comments(project_id,object_id,created_at) where deleted_at is null and object_id is not null;

comment on column project_comments.position is 'Versioned anchor JSON. Canvas anchors use worldX/worldY. Object anchors use normalised localX/localY and lastWorldX/lastWorldY fallback.';
comment on column project_comments.parent_id is 'Thread reply root. Replies inherit project and object scope from their parent.';
