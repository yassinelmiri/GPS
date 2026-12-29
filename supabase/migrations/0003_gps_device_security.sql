-- Per-device credentials: raw tracker tokens are never stored.
alter table public.gps_devices
  add column if not exists ingestion_token_hash text;

create index if not exists gps_devices_company_imei_idx
  on public.gps_devices(company_id, imei);

create index if not exists gps_positions_company_recorded_idx
  on public.gps_positions(company_id, recorded_at desc);

comment on column public.gps_devices.ingestion_token_hash is
  'SHA-256 hash of the per-device ingestion token. The raw token is returned only once at provisioning.';
