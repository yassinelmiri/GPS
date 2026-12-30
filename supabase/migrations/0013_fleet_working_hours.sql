-- Per-administrator working hours and engine-running alerts.
create table if not exists public.fleet_working_hours (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  workspace_owner_id uuid not null references auth.users(id) on delete cascade,
  work_days smallint[] not null default array[1,2,3,4,5]::smallint[],
  holidays date[] not null default '{}'::date[],
  start_time time not null default time '08:00',
  end_time time not null default time '18:00',
  timezone text not null default 'Africa/Casablanca',
  alert_engine_outside_hours boolean not null default true,
  alert_engine_non_working_days boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fleet_working_hours_days_valid
    check (work_days <@ array[0,1,2,3,4,5,6]::smallint[] and cardinality(work_days) between 1 and 7),
  constraint fleet_working_hours_timezone_not_empty check (length(trim(timezone)) > 0),
  constraint fleet_working_hours_unique_workspace unique (company_id, workspace_owner_id)
);

create index if not exists fleet_working_hours_workspace_idx
  on public.fleet_working_hours(company_id, workspace_owner_id);

alter table public.fleet_working_hours enable row level security;
revoke all on public.fleet_working_hours from anon, authenticated;
grant all on public.fleet_working_hours to service_role;

alter table public.module_permissions drop constraint if exists module_permissions_module_key_check;
alter table public.module_permissions add constraint module_permissions_module_key_check
  check (module_key in (
    'dashboard','vehicles','map','gps_devices','trips','drivers','alerts',
    'maintenance','geofences','reports','team','invoices','appearance','fuel',
    'working_hours'
  ));

comment on table public.fleet_working_hours is
  'Working schedule and engine alerts, isolated per administrator workspace.';
