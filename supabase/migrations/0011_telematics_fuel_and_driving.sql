-- Extended telematics, manual fuel entries and driving events for TRAKSYLA.
alter table public.gps_positions
  add column if not exists fuel_level_pct numeric(5,2) check (fuel_level_pct between 0 and 100),
  add column if not exists fuel_liters numeric(9,2) check (fuel_liters >= 0),
  add column if not exists odometer_km numeric(12,1) check (odometer_km >= 0),
  add column if not exists engine_on boolean,
  add column if not exists battery_voltage numeric(6,2),
  add column if not exists coolant_temp_c numeric(6,2),
  add column if not exists engine_rpm integer,
  add column if not exists harsh_acceleration boolean not null default false,
  add column if not exists harsh_braking boolean not null default false,
  add column if not exists harsh_cornering boolean not null default false;

alter table public.vehicles
  add column if not exists odometer_km numeric(12,1),
  add column if not exists fuel_capacity_liters numeric(8,2),
  add column if not exists fuel_type text;

create table if not exists public.fuel_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  workspace_owner_id uuid references auth.users(id) on delete restrict,
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  logged_at timestamptz not null default now(),
  liters numeric(9,2) not null check (liters > 0),
  price_per_liter numeric(10,3) check (price_per_liter >= 0),
  total_cost numeric(12,2) check (total_cost >= 0),
  odometer_km numeric(12,1) check (odometer_km >= 0),
  fuel_level_pct numeric(5,2) check (fuel_level_pct between 0 and 100),
  station text,
  notes text,
  source text not null default 'manual' check (source in ('manual','tracker')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists fuel_logs_vehicle_date_idx on public.fuel_logs(company_id, vehicle_id, logged_at desc);
alter table public.fuel_logs enable row level security;

drop policy if exists fuel_logs_company_access on public.fuel_logs;
create policy fuel_logs_company_access on public.fuel_logs
  for all to authenticated
  using (public.is_company_member(company_id))
  with check (public.is_company_member(company_id));

drop policy if exists fuel_logs_workspace_isolation on public.fuel_logs;
create policy fuel_logs_workspace_isolation on public.fuel_logs as restrictive
  for all to authenticated
  using (private.can_access_workspace(company_id, workspace_owner_id))
  with check (private.can_access_workspace(company_id, workspace_owner_id));

drop trigger if exists stamp_workspace_owner on public.fuel_logs;
create trigger stamp_workspace_owner before insert or update on public.fuel_logs
  for each row execute function private.stamp_workspace_owner();

alter table public.module_permissions drop constraint if exists module_permissions_module_key_check;
alter table public.module_permissions add constraint module_permissions_module_key_check
  check (module_key in (
    'dashboard','vehicles','map','gps_devices','trips','drivers','alerts',
    'maintenance','geofences','reports','team','invoices','appearance','fuel'
  ));

comment on table public.fuel_logs is 'Manual refuelling entries and tracker-reported fuel events, isolated by administrator workspace.';
