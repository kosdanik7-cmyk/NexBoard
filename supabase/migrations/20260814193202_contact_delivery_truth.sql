create table if not exists public_contact_requests (
  id uuid primary key default gen_random_uuid(),
  request_id text not null unique,
  status_token_hash text not null,
  name text not null check(length(name) between 1 and 120),
  email text not null check(length(email) between 3 and 254),
  subject text not null check(length(subject) between 2 and 180),
  message text not null check(length(message) between 10 and 10000),
  delivery_status text not null default 'queued' check(delivery_status in ('queued','sending','sent','failed','retrying')),
  provider_message_id text,
  last_error_code text,
  retry_count integer not null default 0,
  last_attempt_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists public_contact_requests_delivery_idx on public_contact_requests(delivery_status,updated_at desc);
alter table public_contact_requests enable row level security;
revoke all on public_contact_requests from anon,authenticated;

comment on table public_contact_requests is 'Server-only delivery truth for public contact forms; status access requires a per-request capability token.';
