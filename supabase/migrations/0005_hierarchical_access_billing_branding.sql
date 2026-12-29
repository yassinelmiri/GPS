-- Hierarchical team access, dashboard branding and customer invoices.
alter table public.companies
  add column if not exists dashboard_title text not null default 'Tableau de bord',
  add column if not exists dashboard_color text not null default '#2563eb';

create table if not exists public.module_permissions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  module_key text not null check (module_key in (
    'dashboard','vehicles','map','gps_devices','trips','drivers','alerts',
    'maintenance','geofences','reports','team','invoices','appearance'
  )),
  can_view boolean not null default true,
  can_manage boolean not null default false,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id,user_id,module_key)
);
create index if not exists module_permissions_user_idx on public.module_permissions(company_id,user_id);
alter table public.module_permissions enable row level security;
create policy "members read module permissions" on public.module_permissions
  for select to authenticated using (
    public.is_company_member(company_id) and
    (user_id = auth.uid() or private.has_company_role(company_id, array['super_admin','company_admin']))
  );
create policy "admins manage module permissions" on public.module_permissions
  for all to authenticated
  using (private.has_company_role(company_id, array['super_admin','company_admin']))
  with check (private.has_company_role(company_id, array['super_admin','company_admin']));

-- Invoices are issued by the platform/company owner or an authorized company admin.
create index if not exists invoices_company_issued_idx on public.invoices(company_id,issued_at desc);
alter table public.invoices add column if not exists status text not null default 'issued'
  check (status in ('draft','issued','paid','overdue','cancelled'));
alter table public.invoices add column if not exists description text;
alter table public.invoices add column if not exists customer_name text;
alter table public.invoices add column if not exists customer_email text;

drop policy if exists "members read invoices" on public.invoices;
create policy "members read invoices" on public.invoices
  for select to authenticated using (public.is_company_member(company_id));
create policy "admins create invoices" on public.invoices
  for insert to authenticated with check (private.has_company_role(company_id, array['super_admin','company_admin']));
create policy "admins update invoices" on public.invoices
  for update to authenticated
  using (private.has_company_role(company_id, array['super_admin','company_admin']))
  with check (private.has_company_role(company_id, array['super_admin','company_admin']));
