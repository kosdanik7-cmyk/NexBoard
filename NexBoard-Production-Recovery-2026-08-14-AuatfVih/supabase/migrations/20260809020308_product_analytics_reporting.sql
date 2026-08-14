-- Content-free product and reliability reporting for Supabase Studio.
-- Raw events stay service-only. These views intentionally exclude emails,
-- object contents, filenames, share secrets, tokens and free-form text.

create schema if not exists analytics_private;
revoke all on schema analytics_private from public, anon, authenticated;

create index if not exists usage_events_user_time_idx on public.usage_events(user_id, created_at desc);
create index if not exists usage_events_project_time_idx on public.usage_events(project_id, created_at desc) where project_id is not null;
create index if not exists system_metrics_time_name_idx on public.system_metrics(recorded_at desc, metric_name);

create or replace view analytics_private.daily_product_usage
with (security_invoker=true)
as
select
  date_trunc('day', created_at) as day,
  event_name,
  count(*)::bigint as events,
  count(distinct user_id)::bigint as unique_users,
  count(distinct workspace_id)::bigint as workspaces,
  count(distinct project_id)::bigint as projects
from public.usage_events
where created_at >= now() - interval '400 days'
group by 1, 2;

create or replace view analytics_private.save_reliability_30d
with (security_invoker=true)
as
select
  date_trunc('day', created_at) as day,
  count(*) filter (where event_name='save_completed')::bigint as completed,
  count(*) filter (where event_name='save_failed')::bigint as failed,
  round(
    100.0 * count(*) filter (where event_name='save_completed') /
    nullif(count(*) filter (where event_name in ('save_completed','save_failed')), 0),
    2
  ) as success_percent,
  round(avg((properties->>'duration_ms')::numeric) filter (where event_name='save_completed'), 1) as average_duration_ms,
  round((percentile_cont(0.95) within group (order by (properties->>'duration_ms')::numeric)
    filter (where event_name='save_completed' and properties ? 'duration_ms'))::numeric, 0) as p95_duration_ms
from public.usage_events
where created_at >= now() - interval '30 days'
  and event_name in ('save_completed','save_failed')
group by 1;

create or replace view analytics_private.upload_reliability_30d
with (security_invoker=true)
as
select
  date_trunc('day', created_at) as day,
  coalesce(properties->>'category','file') as category,
  count(*) filter (where event_name='upload_completed')::bigint as completed,
  count(*) filter (where event_name='upload_failed')::bigint as failed,
  coalesce(sum((properties->>'bytes')::bigint) filter (where event_name='upload_completed'),0)::bigint as uploaded_bytes,
  round(avg((properties->>'duration_ms')::numeric) filter (where event_name='upload_completed'),1) as average_duration_ms
from public.usage_events
where created_at >= now() - interval '30 days'
  and event_name in ('upload_completed','upload_failed')
group by 1, 2;

create or replace view analytics_private.product_funnel_30d
with (security_invoker=true)
as
select
  count(distinct user_id) filter (where event_name='account_created')::bigint as accounts_created,
  count(distinct user_id) filter (where event_name='login_completed')::bigint as users_logged_in,
  count(distinct user_id) filter (where event_name='project_created')::bigint as project_creators,
  count(distinct user_id) filter (where event_name='project_opened')::bigint as project_users,
  count(distinct user_id) filter (where event_name='collaboration_joined')::bigint as collaborators,
  count(distinct user_id) filter (where event_name='upgrade_started')::bigint as upgrade_starts,
  count(distinct user_id) filter (where event_name='subscription_activated')::bigint as subscriptions_activated
from public.usage_events
where created_at >= now() - interval '30 days';

create or replace view analytics_private.system_health_hourly
with (security_invoker=true)
as
select
  date_trunc('hour', recorded_at) as hour,
  metric_name,
  count(*)::bigint as samples,
  round(avg(value)::numeric,2) as average,
  round(max(value)::numeric,2) as maximum,
  round((percentile_cont(0.95) within group (order by value))::numeric,2) as p95
from public.system_metrics
where recorded_at >= now() - interval '30 days'
group by 1, 2;

comment on schema analytics_private is 'Content-free operational and product reporting. Query in Supabase SQL Editor; never expose through the Data API.';
comment on view analytics_private.daily_product_usage is 'Daily event volumes and anonymous aggregate adoption counts.';
comment on view analytics_private.save_reliability_30d is 'Save success and latency without canvas content.';
comment on view analytics_private.upload_reliability_30d is 'Upload success, volume and latency without filenames.';
comment on view analytics_private.product_funnel_30d is 'Thirty-day aggregate activation and conversion funnel.';
comment on view analytics_private.system_health_hourly is 'Hourly API and dependency metric aggregates.';

revoke all on all tables in schema analytics_private from public, anon, authenticated;
grant usage on schema analytics_private to service_role;
grant select on all tables in schema analytics_private to service_role;
