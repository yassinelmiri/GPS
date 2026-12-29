-- Per-administrator fleet workspaces inside the existing company.
-- Existing records are retained and assigned to the company owner; new records
-- are automatically assigned to the administrator who owns the workspace.

create or replace function private.current_workspace_owner(target_company uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when m.role = 'super_admin' then m.user_id
    when m.role = 'company_admin' then m.user_id
    else coalesce(m.manager_id, m.user_id)
  end
  from public.company_members m
  where m.company_id = target_company
    and m.user_id = (select auth.uid())
  limit 1;
$$;

create or replace function private.can_access_workspace(target_company uuid, target_owner uuid)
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
      and (
        m.role = 'super_admin'
        or target_owner = case
          when m.role = 'company_admin' then m.user_id
          else coalesce(m.manager_id, m.user_id)
        end
      )
  );
$$;

revoke all on function private.current_workspace_owner(uuid) from public;
revoke all on function private.can_access_workspace(uuid,uuid) from public;
grant execute on function private.current_workspace_owner(uuid) to authenticated;
grant execute on function private.can_access_workspace(uuid,uuid) to authenticated;

create or replace function private.stamp_workspace_owner()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  resolved_owner uuid;
begin
  if tg_op = 'INSERT' then
    if (select auth.uid()) is not null then
      resolved_owner := private.current_workspace_owner(new.company_id);
      if resolved_owner is null then
        raise exception 'No authorized workspace membership for this company';
      end if;
      new.workspace_owner_id := resolved_owner;
    elsif new.workspace_owner_id is null then
      raise exception 'workspace_owner_id is required for trusted server inserts';
    end if;
    return new;
  end if;

  if new.company_id is distinct from old.company_id
     or new.workspace_owner_id is distinct from old.workspace_owner_id then
    raise exception 'Workspace ownership cannot be changed';
  end if;
  return new;
end;
$$;

do $$
declare
  table_name text;
  owner_id uuid;
begin
  foreach table_name in array array[
    'vehicles','drivers','gps_devices','gps_positions','trips','trip_points',
    'geofences','alerts','maintenance_records','gps_provider_configs',
    'notifications','payments','invoices','audit_logs','subscriptions'
  ] loop
    execute format(
      'alter table public.%I add column if not exists workspace_owner_id uuid references auth.users(id) on delete restrict',
      table_name
    );

    execute format(
      'update public.%I t set workspace_owner_id = coalesce(
        (select m.user_id from public.company_members m
         where m.company_id = t.company_id and m.role = ''super_admin''
         order by m.created_at asc limit 1),
        (select m.user_id from public.company_members m
         where m.company_id = t.company_id and m.role = ''company_admin''
         order by m.created_at asc limit 1)
      ) where t.workspace_owner_id is null',
      table_name
    );

    execute format(
      'create index if not exists %I on public.%I(company_id, workspace_owner_id)',
      table_name || '_workspace_owner_idx', table_name
    );

    execute format(
      'drop trigger if exists stamp_workspace_owner on public.%I',
      table_name
    );
    execute format(
      'create trigger stamp_workspace_owner before insert or update on public.%I
       for each row execute function private.stamp_workspace_owner()',
      table_name
    );

    execute format(
      'drop policy if exists %I on public.%I',
      table_name || '_workspace_isolation', table_name
    );
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated
       using (private.can_access_workspace(company_id, workspace_owner_id))
       with check (private.can_access_workspace(company_id, workspace_owner_id))',
      table_name || '_workspace_isolation', table_name
    );
  end loop;
end;
$$;

comment on column public.vehicles.workspace_owner_id is 'Administrator workspace owner; super_admin can supervise all workspaces.';
comment on column public.gps_devices.workspace_owner_id is 'Administrator workspace owner; used to scope authenticated GPS ingestion.';
