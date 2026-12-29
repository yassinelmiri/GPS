-- Additional platform modules and tenant-safe policies.
create table if not exists public.trip_points (
 id bigint generated always as identity primary key, company_id uuid not null references public.companies(id) on delete cascade,
 trip_id uuid not null references public.trips(id) on delete cascade, latitude double precision not null check(latitude between -90 and 90),
 longitude double precision not null check(longitude between -180 and 180), recorded_at timestamptz not null
);
create index if not exists trip_points_trip_time_idx on public.trip_points(trip_id,recorded_at);
create table if not exists public.notifications (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 user_id uuid references auth.users(id) on delete cascade, title text not null, body text not null,
 read_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.plans (
 code text primary key, name text not null, monthly_price numeric(12,2), annual_price numeric(12,2),
 vehicle_limit integer not null, features jsonb not null default '{}'::jsonb, active boolean not null default true
);
create table if not exists public.payments (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 subscription_id uuid references public.subscriptions(id) on delete set null, provider text not null,
 provider_payment_id text, amount numeric(12,2) not null, currency char(3) not null default 'EUR',
 status text not null, paid_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.invoices (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 payment_id uuid references public.payments(id) on delete set null, invoice_number text not null,
 amount numeric(12,2) not null, currency char(3) not null default 'EUR', issued_at timestamptz not null default now(),
 due_at timestamptz, document_url text, unique(company_id,invoice_number)
);
create table if not exists public.audit_logs (
 id bigint generated always as identity primary key, company_id uuid references public.companies(id) on delete cascade,
 actor_id uuid references auth.users(id) on delete set null, action text not null, resource_type text not null,
 resource_id text, metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create table if not exists public.gps_provider_configs (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies(id) on delete cascade,
 provider_code text not null, label text not null, config jsonb not null default '{}'::jsonb,
 enabled boolean not null default false, created_at timestamptz not null default now(), unique(company_id,provider_code)
);
create index if not exists vehicles_company_status_idx on public.vehicles(company_id,status);
create index if not exists alerts_company_created_idx on public.alerts(company_id,created_at desc);
create index if not exists notifications_user_created_idx on public.notifications(user_id,created_at desc);
create index if not exists trips_company_started_idx on public.trips(company_id,started_at desc);
create index if not exists audit_logs_company_created_idx on public.audit_logs(company_id,created_at desc);
alter table public.trip_points enable row level security;
alter table public.notifications enable row level security;
alter table public.payments enable row level security;
alter table public.invoices enable row level security;
alter table public.audit_logs enable row level security;
alter table public.gps_provider_configs enable row level security;
alter table public.plans enable row level security;
create policy "members access trip points" on public.trip_points for select using(public.is_company_member(company_id));
create policy "members access own notifications" on public.notifications for all using(public.is_company_member(company_id) and (user_id is null or user_id=auth.uid())) with check(public.is_company_member(company_id) and (user_id is null or user_id=auth.uid()));
create policy "members read payments" on public.payments for select using(public.is_company_member(company_id));
create policy "members read invoices" on public.invoices for select using(public.is_company_member(company_id));
create policy "members read audit logs" on public.audit_logs for select using(public.is_company_member(company_id));
create policy "members manage gps provider configs" on public.gps_provider_configs for all using(public.is_company_member(company_id)) with check(public.is_company_member(company_id));
create policy "authenticated users read active plans" on public.plans for select using(active=true);
-- Contact requests are public-write only through a server-validated endpoint; do not grant anon table access.
