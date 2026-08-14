alter table integration_connections
  add column if not exists verification_status text not null default 'unverified'
    check (verification_status in ('unverified','verified','needs_reconnect','failed')),
  add column if not exists last_verification_attempt_at timestamptz,
  add column if not exists last_verified_at timestamptz,
  add column if not exists last_verification_error_code text,
  add column if not exists permissions_summary jsonb not null default '{}'::jsonb;

create index if not exists integration_connections_verification_idx
  on integration_connections(user_id,provider,verification_status,updated_at desc)
  where revoked_at is null;

comment on column integration_connections.verification_status is
  'Provider-token truth. A row is shown as connected only after the provider acknowledges the token.';
comment on column integration_connections.permissions_summary is
  'Non-secret provider permission/account summary safe to return to the owning user.';
