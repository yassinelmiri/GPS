-- FleetPilot initial multi-tenant schema. Apply through Supabase migrations.
create extension if not exists pgcrypto;
create table if not exists public.companies (
 id uuid primary key default gen_random_uuid(), name text not null, slug text not null unique,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade, full_name text, phone text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.company_members (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check(role in ('company_admin','fleet_manager','dispatcher','driver','super_admin')),
 created_at timestamptz not null default now(), unique(company_id,user_id)
);
create table if not exists public.vehicles (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 registration text not null, make text, model text, category text, status text not null default 'offline'
 check(status in ('moving','stopped','offline')), gps_device_id uuid, assigned_driver_id uuid,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(company_id,registration)
);
create table if not exists public.drivers (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 full_name text not null, phone text, email text, licence_number text, created_at timestamptz not null default now()
);
create table if not exists public.gps_devices (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 imei text not null unique, provider text not null, protocol text, last_seen_at timestamptz, created_at timestamptz not null default now()
);
alter table public.vehicles add constraint vehicles_gps_device_fk foreign key(gps_device_id) references public.gps_devices(id) on delete set null;
alter table public.vehicles add constraint vehicles_driver_fk foreign key(assigned_driver_id) references public.drivers(id) on delete set null;
create table if not exists public.gps_positions (
 id bigint generated always as identity primary key, company_id uuid not null references public.companies(id) on delete cascade,
 vehicle_id uuid not null references public.vehicles(id) on delete cascade, latitude double precision not null check(latitude between -90 and 90),
 longitude double precision not null check(longitude between -180 and 180), speed_kmh numeric(7,2), heading numeric(6,2),
 recorded_at timestamptz not null, received_at timestamptz not null default now(), source text not null check(source in ('live','demo'))
);
create index if not exists gps_positions_vehicle_time_idx on public.gps_positions(vehicle_id,recorded_at desc);
create table if not exists public.trips (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 vehicle_id uuid not null references public.vehicles(id) on delete cascade, started_at timestamptz not null, ended_at timestamptz,
 distance_km numeric(10,2), created_at timestamptz not null default now()
);
create table if not exists public.geofences (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 name text not null, shape jsonb not null, created_at timestamptz not null default now()
);
create table if not exists public.alerts (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 vehicle_id uuid references public.vehicles(id) on delete set null, kind text not null, message text not null,
 read_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.maintenance_records (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 vehicle_id uuid not null references public.vehicles(id) on delete cascade, kind text not null, due_at date,
 cost numeric(12,2), notes text, completed_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.subscriptions (
 id uuid primary key default gen_random_uuid(), company_id uuid not null unique references public.companies(id) on delete cascade,
 plan_code text not null, status text not null default 'trial', vehicle_limit integer not null default 5,
 current_period_end timestamptz, provider text, provider_reference text, created_at timestamptz not null default now()
);
create table if not exists public.contact_requests (
 id uuid primary key default gen_random_uuid(), first_name text not null, last_name text not null,
 email text not null, phone text, company text, vehicle_count integer, message text,
 created_at timestamptz not null default now()
);
create or replace function public.is_company_member(target_company uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.company_members m where m.company_id=target_company and m.user_id=auth.uid()); $$;
alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.vehicles enable row level security;
alter table public.drivers enable row level security;
alter table public.gps_devices enable row level security;
alter table public.gps_positions enable row level security;
alter table public.trips enable row level security;
alter table public.geofences enable row level security;
alter table public.alerts enable row level security;
alter table public.maintenance_records enable row level security;
alter table public.subscriptions enable row level security;
create policy "members read own companies" on public.companies for select using(public.is_company_member(id));
create policy "members read own memberships" on public.company_members for select using(user_id=auth.uid() or public.is_company_member(company_id));
create policy "company members access vehicles" on public.vehicles for all using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
create policy "company members access drivers" on public.drivers for all using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
create policy "company members access devices" on public.gps_devices for all using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
create policy "company members access positions" on public.gps_positions for select using(public.is_company_member(company_id));
create policy "company members access trips" on public.trips for all using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
create policy "company members access geofences" on public.geofences for all using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
create policy "company members access alerts" on public.alerts for all using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
create policy "company members access maintenance" on public.maintenance_records for all using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
create policy "company members read subscriptions" on public.subscriptions for select using(public.is_company_member(company_id));
