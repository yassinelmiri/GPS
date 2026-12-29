-- Enforce delegated module permissions at the database layer (not only in the UI).
create or replace function private.has_module_access(
  target_company uuid,
  target_module text,
  needs_manage boolean default false
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  actor_role text;
  permission_rows integer;
  allowed boolean;
begin
  select m.role into actor_role
  from public.company_members m
  where m.company_id = target_company and m.user_id = (select auth.uid())
  limit 1;

  if actor_role is null then return false; end if;
  if actor_role = 'super_admin' then return true; end if;

  select count(*) into permission_rows
  from public.module_permissions p
  where p.company_id = target_company and p.user_id = (select auth.uid());

  -- Existing company admins keep their historical full access until the owner
  -- explicitly configures delegated permissions for them.
  if actor_role = 'company_admin' and permission_rows = 0 then return true; end if;

  select case when needs_manage then p.can_view and p.can_manage else p.can_view end
    into allowed
  from public.module_permissions p
  where p.company_id = target_company
    and p.user_id = (select auth.uid())
    and p.module_key = target_module;

  return coalesce(allowed, false);
end;
$$;

revoke all on function private.has_module_access(uuid,text,boolean) from public;
grant execute on function private.has_module_access(uuid,text,boolean) to authenticated;

-- Dashboard / company settings
drop policy if exists "members read own companies" on public.companies;
create policy "members read company when dashboard allowed" on public.companies
  for select to authenticated using (private.has_module_access(id,'dashboard',false));

-- Fleet modules
drop policy if exists "members read company vehicles" on public.vehicles;
drop policy if exists "managers create company vehicles" on public.vehicles;
drop policy if exists "managers update company vehicles" on public.vehicles;
drop policy if exists "admins delete company vehicles" on public.vehicles;
create policy "vehicles module read" on public.vehicles for select to authenticated
  using (private.has_module_access(company_id,'vehicles',false));
create policy "vehicles module insert" on public.vehicles for insert to authenticated
  with check (private.has_module_access(company_id,'vehicles',true));
create policy "vehicles module update" on public.vehicles for update to authenticated
  using (private.has_module_access(company_id,'vehicles',true))
  with check (private.has_module_access(company_id,'vehicles',true));
create policy "vehicles module delete" on public.vehicles for delete to authenticated
  using (private.has_module_access(company_id,'vehicles',true));

drop policy if exists "members read company drivers" on public.drivers;
drop policy if exists "managers create company drivers" on public.drivers;
drop policy if exists "managers update company drivers" on public.drivers;
drop policy if exists "admins delete company drivers" on public.drivers;
create policy "drivers module read" on public.drivers for select to authenticated
  using (private.has_module_access(company_id,'drivers',false));
create policy "drivers module insert" on public.drivers for insert to authenticated
  with check (private.has_module_access(company_id,'drivers',true));
create policy "drivers module update" on public.drivers for update to authenticated
  using (private.has_module_access(company_id,'drivers',true))
  with check (private.has_module_access(company_id,'drivers',true));
create policy "drivers module delete" on public.drivers for delete to authenticated
  using (private.has_module_access(company_id,'drivers',true));

drop policy if exists "members read company devices" on public.gps_devices;
drop policy if exists "admins create company devices" on public.gps_devices;
drop policy if exists "admins update company devices" on public.gps_devices;
drop policy if exists "admins delete company devices" on public.gps_devices;
create policy "gps devices module read" on public.gps_devices for select to authenticated
  using (private.has_module_access(company_id,'gps_devices',false));
create policy "gps devices module insert" on public.gps_devices for insert to authenticated
  with check (private.has_module_access(company_id,'gps_devices',true));
create policy "gps devices module update" on public.gps_devices for update to authenticated
  using (private.has_module_access(company_id,'gps_devices',true))
  with check (private.has_module_access(company_id,'gps_devices',true));
create policy "gps devices module delete" on public.gps_devices for delete to authenticated
  using (private.has_module_access(company_id,'gps_devices',true));

drop policy if exists "company members access positions" on public.gps_positions;
create policy "map module read positions" on public.gps_positions for select to authenticated
  using (private.has_module_access(company_id,'map',false));

drop policy if exists "company members access trips" on public.trips;
create policy "trips module read" on public.trips for select to authenticated
  using (private.has_module_access(company_id,'trips',false));
create policy "trips module insert" on public.trips for insert to authenticated
  with check (private.has_module_access(company_id,'trips',true));
create policy "trips module update" on public.trips for update to authenticated
  using (private.has_module_access(company_id,'trips',true))
  with check (private.has_module_access(company_id,'trips',true));
create policy "trips module delete" on public.trips for delete to authenticated
  using (private.has_module_access(company_id,'trips',true));

drop policy if exists "company members access geofences" on public.geofences;
create policy "geofences module all" on public.geofences for all to authenticated
  using (private.has_module_access(company_id,'geofences',true))
  with check (private.has_module_access(company_id,'geofences',true));
create policy "geofences module read" on public.geofences for select to authenticated
  using (private.has_module_access(company_id,'geofences',false));

drop policy if exists "company members access alerts" on public.alerts;
create policy "alerts module read" on public.alerts for select to authenticated
  using (private.has_module_access(company_id,'alerts',false));
create policy "alerts module update" on public.alerts for update to authenticated
  using (private.has_module_access(company_id,'alerts',true))
  with check (private.has_module_access(company_id,'alerts',true));

drop policy if exists "company members access maintenance" on public.maintenance_records;
create policy "maintenance module all" on public.maintenance_records for all to authenticated
  using (private.has_module_access(company_id,'maintenance',true))
  with check (private.has_module_access(company_id,'maintenance',true));
create policy "maintenance module read" on public.maintenance_records for select to authenticated
  using (private.has_module_access(company_id,'maintenance',false));

-- Billing visibility can be delegated; invoice creation and status changes require manage access.
drop policy if exists "members read invoices" on public.invoices;
drop policy if exists "admins create invoices" on public.invoices;
drop policy if exists "admins update invoices" on public.invoices;
create policy "invoices module read" on public.invoices for select to authenticated
  using (private.has_module_access(company_id,'invoices',false));
create policy "invoices module insert" on public.invoices for insert to authenticated
  with check (private.has_module_access(company_id,'invoices',true));
create policy "invoices module update" on public.invoices for update to authenticated
  using (private.has_module_access(company_id,'invoices',true))
  with check (private.has_module_access(company_id,'invoices',true));

-- Only users with the team module can list/manage delegated permissions.
drop policy if exists "admins manage module permissions" on public.module_permissions;
create policy "team module manage permissions" on public.module_permissions
  for all to authenticated
  using (private.has_module_access(company_id,'team',true))
  with check (private.has_module_access(company_id,'team',true));

-- Trip history points follow the same delegated access as the Trips module.
drop policy if exists "members access trip points" on public.trip_points;
create policy "trips module read points" on public.trip_points for select to authenticated
  using (private.has_module_access(company_id,'trips',false));
