update plan_entitlements
set catalogue_version=4,
    entitlements=jsonb_set(entitlements,'{catalogue_version}','4'::jsonb,true)
      || jsonb_build_object('watermark_branding',plan_id in ('business','enterprise')),
    updated_at=now();

insert into feature_flags(key,enabled,rules)
values('watermark_branding',true,'{"description":"Custom watermarks are enforced server-side for Business and Enterprise.","rolloutPercent":100,"minimumPlan":"business"}')
on conflict(key) do update set enabled=true,rules=excluded.rules,updated_at=now();
