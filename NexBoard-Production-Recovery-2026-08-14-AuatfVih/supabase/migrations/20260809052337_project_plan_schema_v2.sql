begin;

-- Backfill only the new v2 keys. Legacy roadmap/milestone keys remain during
-- the compatibility window so this migration is retry-safe and non-destructive.
update canvas_objects o
set data = o.data || jsonb_build_object(
  'projectPlanVersion', 2,
  'projectPlanView', coalesce(nullif(o.data->>'projectPlanView',''),'timeline'),
  'projectPlanScale', coalesce(nullif(o.data->>'projectPlanScale',''),nullif(o.data->>'roadmapScale',''),'month'),
  'projectPlanItems', case
    when jsonb_typeof(o.data->'projectPlanItems')='array' then o.data->'projectPlanItems'
    when jsonb_typeof(o.data->'roadmapItems')='array' then o.data->'roadmapItems'
    when jsonb_typeof(o.data->'milestones')='array' then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',coalesce(nullif(item->>'id',''),'milestone_'||ordinality),
        'type','milestone','title',coalesce(nullif(item->>'title',''),'Milestone'),
        'description','','owner','','status',coalesce(nullif(item->>'status',''),'planned'),
        'priority','normal','progress',case when item->>'status'='done' then 100 else 0 end,
        'startDate',coalesce(item->>'date',current_date::text),'endDate',coalesce(item->>'date',current_date::text),
        'milestoneDate',coalesce(item->>'date',current_date::text),'tags','[]'::jsonb,
        'dependencyIds','[]'::jsonb,'parentId',null,'collapsed',false,'linkedTaskId',null
      ) order by ordinality)
      from jsonb_array_elements(o.data->'milestones') with ordinality legacy(item,ordinality)
    ),'[]'::jsonb)
    else '[]'::jsonb
  end
), updated_at=now()
where o.type='timeline' and o.deleted_at is null
  and coalesce((o.data->>'projectPlanVersion')::integer,0)<2;

-- Validation after the backfill. A failed assertion aborts the whole migration.
do $$
declare invalid_rows bigint;
begin
  select count(*) into invalid_rows from canvas_objects
  where type='timeline' and deleted_at is null
    and (coalesce((data->>'projectPlanVersion')::integer,0)<>2 or jsonb_typeof(data->'projectPlanItems')<>'array');
  if invalid_rows<>0 then raise exception 'Project Plan v2 backfill left % invalid rows',invalid_rows; end if;
end $$;

insert into feature_flags(key,enabled,rules)
values('project_plan_v2',true,'{"description":"Project Plan replaces the legacy Roadmap UI with timeline and list views.","rolloutPercent":100,"schemaVersion":2,"legacyReadCompatibility":true}')
on conflict(key) do update set enabled=true,rules=excluded.rules,updated_at=now();

insert into schema_migrations(version,name) values('20260809052337','project_plan_schema_v2') on conflict(version) do nothing;

commit;

-- Expected row count after application:
-- select count(*) from canvas_objects where type='timeline' and deleted_at is null;
-- must equal:
-- select count(*) from canvas_objects where type='timeline' and deleted_at is null and data->>'projectPlanVersion'='2';
-- Lock impact: row locks only for live timeline objects during the update.
-- Forward-fix path: add a later migration; never remove legacy keys until production validation completes.
