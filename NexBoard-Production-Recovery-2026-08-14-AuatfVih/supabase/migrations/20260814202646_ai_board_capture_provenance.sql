begin;

alter table upload_sessions add column if not exists purpose text;
alter table upload_sessions drop constraint if exists upload_sessions_purpose_check;
alter table upload_sessions add constraint upload_sessions_purpose_check
  check (purpose is null or purpose in ('ai_board_capture')) not valid;
alter table upload_sessions validate constraint upload_sessions_purpose_check;

comment on column upload_sessions.purpose is
  'Server-validated provenance for narrowly scoped internal uploads. Ordinary board uploads remain null.';

commit;
