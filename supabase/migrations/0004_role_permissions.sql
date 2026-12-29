-- Restrict writes to fleet-management roles. Read access remains tenant-scoped.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.has_company_role(target_company uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_members m
    where m.company_id = target_company
      and m.user_id = (select auth.uid())
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function private.has_company_role(uuid, text[]) from public;
grant execute on function private.has_company_role(uuid, text[]) to authenticated;

drop policy if exists "company members access vehicles" on public.vehicles;
create policy "members read company vehicles" on public.vehicles
  for select to authenticated
  using (public.is_company_member(company_id));
create policy "managers create company vehicles" on public.vehicles
  for insert to authenticated
  with check (private.has_company_role(company_id, array['super_admin','company_admin','fleet_manager']));
create policy "managers update company vehicles" on public.vehicles
  for update to authenticated
  using (private.has_company_role(company_id, array['super_admin','company_admin','fleet_manager']))
  with check (private.has_company_role(company_id, array['super_admin','company_admin','fleet_manager']));
create policy "admins delete company vehicles" on public.vehicles
  for delete to authenticated
  using (private.has_company_role(company_id, array['super_admin','company_admin']));

drop policy if exists "company members access drivers" on public.drivers;
create policy "members read company drivers" on public.drivers
  for select to authenticated
  using (public.is_company_member(company_id));
create policy "managers create company drivers" on public.drivers
  for insert to authenticated
  with check (private.has_company_role(company_id, array['super_admin','company_admin','fleet_manager']));
create policy "managers update company drivers" on public.drivers
  for update to authenticated
  using (private.has_company_role(company_id, array['super_admin','company_admin','fleet_manager']))
  with check (private.has_company_role(company_id, array['super_admin','company_admin','fleet_manager']));
create policy "admins delete company drivers" on public.drivers
  for delete to authenticated
  using (private.has_company_role(company_id, array['super_admin','company_admin']));

drop policy if exists "company members access devices" on public.gps_devices;
create policy "members read company devices" on public.gps_devices
  for select to authenticated
  using (public.is_company_member(company_id));
create policy "admins create company devices" on public.gps_devices
  for insert to authenticated
  with check (private.has_company_role(company_id, array['super_admin','company_admin']));
create policy "admins update company devices" on public.gps_devices
  for update to authenticated
  using (private.has_company_role(company_id, array['super_admin','company_admin']))
  with check (private.has_company_role(company_id, array['super_admin','company_admin']));
create policy "admins delete company devices" on public.gps_devices
  for delete to authenticated
  using (private.has_company_role(company_id, array['super_admin','company_admin']));

-- Do not expose device credential hashes through the Data API.
revoke select on public.gps_devices from anon, authenticated;
grant select (id, company_id, imei, provider, protocol, last_seen_at, created_at)
  on public.gps_devices to authenticated;
