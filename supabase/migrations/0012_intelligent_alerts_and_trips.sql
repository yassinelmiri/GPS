-- Intelligent alerts and richer automatic trip tracking.
alter table public.trips
  add column if not exists source text not null default 'manual'
    check (source in ('manual','gps')),
  add column if not exists last_movement_at timestamptz,
  add column if not exists start_latitude double precision,
  add column if not exists start_longitude double precision,
  add column if not exists end_latitude double precision,
  add column if not exists end_longitude double precision;

create index if not exists trips_company_vehicle_started_idx
  on public.trips(company_id, vehicle_id, started_at desc);

create index if not exists alerts_company_vehicle_kind_created_idx
  on public.alerts(company_id, vehicle_id, kind, created_at desc);
