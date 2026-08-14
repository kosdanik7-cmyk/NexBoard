alter table invitations add column if not exists email_delivery_status text not null default 'queued';
alter table invitations add column if not exists provider_message_id text;
alter table invitations add column if not exists email_sent_at timestamptz;
alter table invitations add column if not exists email_last_error_code text;
alter table invitations add column if not exists email_last_attempt_at timestamptz;
alter table invitations add column if not exists retry_count integer not null default 0;

alter table invitations drop constraint if exists invitations_email_delivery_status_check;
alter table invitations add constraint invitations_email_delivery_status_check
  check (email_delivery_status in ('queued','sending','sent','failed','retrying'));

create index if not exists invitations_email_delivery_pending_idx
  on invitations(email_delivery_status,email_last_attempt_at)
  where status='pending' and email_delivery_status in ('queued','sending','retrying','failed');

comment on column invitations.email_delivery_status is 'Application-email delivery state; invitation acceptance remains independent from email delivery.';
comment on column invitations.provider_message_id is 'Transactional email provider acknowledgement identifier; never an invitation token.';

alter table email_deliveries add column if not exists request_id text;
create index if not exists email_deliveries_request_idx on email_deliveries(request_id) where request_id is not null;
