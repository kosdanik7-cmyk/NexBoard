-- Retire the former Workshop and Automation products without destroying prior
-- user output. The source tables remain as a read-only archival record for
-- controlled support/export work, while every execution path is disabled.

update public.automation_rules
set enabled = false,
    deleted_at = coalesce(deleted_at, now()),
    updated_at = now()
where enabled or deleted_at is null;

update public.automation_runs
set status = 'cancelled',
    error = coalesce(error, '{"code":"FEATURE_RETIRED","message":"The NexBoard Automation product has been retired."}'::jsonb),
    finished_at = coalesce(finished_at, now())
where status in ('preview', 'queued', 'running');

update public.jobs
set status = 'cancelled',
    cancel_requested_at = coalesce(cancel_requested_at, now()),
    error_code = 'FEATURE_RETIRED',
    failure_reason = '{"code":"FEATURE_RETIRED","message":"The NexBoard Automation product has been retired."}'::jsonb,
    updated_at = now()
where type = 'automation.run'
  and status in ('queued', 'retry', 'running');

update public.workshop_sessions
set phase = 'ended',
    ended_at = coalesce(ended_at, now())
where phase <> 'ended';

revoke all on table public.automation_rules from anon, authenticated;
revoke all on table public.automation_runs from anon, authenticated;
revoke all on table public.workshop_sessions from anon, authenticated;
revoke all on table public.workshop_ideas from anon, authenticated;
revoke all on table public.workshop_votes from anon, authenticated;

update public.plan_entitlements
set entitlements = entitlements - 'automation_allowance',
    updated_at = now()
where entitlements ? 'automation_allowance';

comment on table public.automation_rules is
  'Retired NexBoard feature archive. No product API or worker may execute these rules.';
comment on table public.automation_runs is
  'Retired NexBoard feature archive retained for audit and support export.';
comment on table public.workshop_sessions is
  'Retired NexBoard feature archive retained so historical workshop output is not lost.';
