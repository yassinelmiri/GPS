-- Explicit reporting line: the owner manages admins; each admin manages only its own agents.
alter table public.company_members
  add column if not exists manager_id uuid references auth.users(id) on delete set null;
create index if not exists company_members_manager_idx
  on public.company_members(company_id,manager_id,role);

-- Assign legacy administrators to the company owner, and legacy agents to the
-- oldest company administrator where one exists.
update public.company_members cm
set manager_id = (
  select owner.user_id from public.company_members owner
  where owner.company_id = cm.company_id and owner.role = 'super_admin'
  order by owner.created_at asc limit 1
)
where cm.manager_id is null and cm.role = 'company_admin';

update public.company_members cm
set manager_id = coalesce(
  (select admin.user_id from public.company_members admin
   where admin.company_id = cm.company_id and admin.role = 'company_admin'
   order by admin.created_at asc limit 1),
  (select owner.user_id from public.company_members owner
   where owner.company_id = cm.company_id and owner.role = 'super_admin'
   order by owner.created_at asc limit 1)
)
where cm.manager_id is null and cm.role in ('fleet_manager','dispatcher','driver');
