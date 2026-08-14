-- Development seed values mirror packages/contracts/src/plans.ts exactly.
-- Production is migrated with the same catalogue; this seed must never
-- reintroduce the pre-independent entitlements after `supabase db reset`.
insert into plan_entitlements(plan_id,name,catalogue_version,entitlements) values
('free','Free',2,'{"catalogue_version":2,"workspace_limit":1,"project_limit":10,"collaborator_limit":5,"storage_bytes":268435456,"max_file_bytes":26214400,"max_image_bytes":10485760,"max_pdf_bytes":10485760,"max_office_bytes":10485760,"max_video_bytes":26214400,"max_audio_bytes":15728640,"max_video_duration_seconds":120,"max_files_per_upload":5,"max_concurrent_uploads":2,"version_retention_days":30,"recycle_retention_days":7,"ai_monthly_requests":10,"ai_monthly_tokens":250000,"ai_file_ingestion":false,"ai_image_generation":false,"guest_review":false,"advanced_sharing":false,"public_portal":false,"template_allowance":"community","integration_allowance":"basic","enterprise_controls":false,"export_resolution":"1080p","grace_period_days":3,"realtime_collaboration":true}'),
('pro','Pro',2,'{"catalogue_version":2,"workspace_limit":0,"project_limit":0,"collaborator_limit":25,"storage_bytes":2684354560,"max_file_bytes":209715200,"max_image_bytes":104857600,"max_pdf_bytes":52428800,"max_office_bytes":52428800,"max_video_bytes":209715200,"max_audio_bytes":78643200,"max_video_duration_seconds":900,"max_files_per_upload":15,"max_concurrent_uploads":6,"version_retention_days":90,"recycle_retention_days":30,"ai_monthly_requests":50,"ai_monthly_tokens":2000000,"ai_file_ingestion":true,"ai_image_generation":true,"guest_review":true,"advanced_sharing":true,"public_portal":false,"template_allowance":"private","integration_allowance":"standard","enterprise_controls":false,"export_resolution":"1440p","grace_period_days":7,"realtime_collaboration":true}'),
('ultra','Ultra',2,'{"catalogue_version":2,"workspace_limit":0,"project_limit":0,"collaborator_limit":100,"storage_bytes":16106127360,"max_file_bytes":786432000,"max_image_bytes":524288000,"max_pdf_bytes":157286400,"max_office_bytes":157286400,"max_video_bytes":786432000,"max_audio_bytes":262144000,"max_video_duration_seconds":3600,"max_files_per_upload":30,"max_concurrent_uploads":12,"version_retention_days":0,"recycle_retention_days":90,"ai_monthly_requests":250,"ai_monthly_tokens":10000000,"ai_file_ingestion":true,"ai_image_generation":true,"guest_review":true,"advanced_sharing":true,"public_portal":true,"template_allowance":"workspace","integration_allowance":"advanced","enterprise_controls":false,"export_resolution":"4k","grace_period_days":14,"realtime_collaboration":true}'),
('enterprise','Enterprise',2,'{"catalogue_version":2,"workspace_limit":0,"project_limit":0,"collaborator_limit":0,"storage_bytes":0,"max_file_bytes":0,"max_image_bytes":0,"max_pdf_bytes":0,"max_office_bytes":0,"max_video_bytes":0,"max_audio_bytes":0,"max_video_duration_seconds":0,"max_files_per_upload":50,"max_concurrent_uploads":30,"version_retention_days":0,"recycle_retention_days":365,"ai_monthly_requests":0,"ai_monthly_tokens":0,"ai_file_ingestion":true,"ai_image_generation":true,"guest_review":true,"advanced_sharing":true,"public_portal":true,"template_allowance":"enterprise","integration_allowance":"enterprise","enterprise_controls":true,"export_resolution":"4k","grace_period_days":30,"realtime_collaboration":true}')
on conflict(plan_id) do update set name=excluded.name,catalogue_version=excluded.catalogue_version,entitlements=excluded.entitlements,updated_at=now();

insert into feature_flags(key,enabled,rules) values
('new_auth',true,'{}'),
('new_sync',true,'{}'),
('new_storage',true,'{}'),
('new_billing',true,'{}'),
('base44_read_fallback',false,'{}'),
('authoritative_plans',true,'{"catalogueVersion":2}'),
('new_storage_accounting',true,'{"categoryVersion":2}'),
('all_plan_general_uploads',true,'{}'),
('ai_file_entitlement_gate',true,'{}')
on conflict(key) do update set enabled=excluded.enabled,rules=excluded.rules,updated_at=now();
