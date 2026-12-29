-- Keep visual identity isolated per owner/administrator.
create table if not exists public.user_branding (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  dashboard_title text not null default 'TRAKSYLA',
  dashboard_color text not null default '#dc2626',
  logo_url text,
  updated_at timestamptz not null default now(),
  primary key (company_id,user_id),
  constraint user_branding_title_length check (char_length(dashboard_title) between 2 and 70),
  constraint user_branding_color_format check (dashboard_color ~ '^#[0-9a-fA-F]{6}$')
);
create index if not exists user_branding_company_idx on public.user_branding(company_id,user_id);
alter table public.user_branding enable row level security;
drop policy if exists "users read own branding" on public.user_branding;
create policy "users read own branding" on public.user_branding
  for select to authenticated using (
    user_id = auth.uid() or exists (
      select 1 from public.company_members cm
      where cm.company_id = user_branding.company_id
        and cm.user_id = auth.uid()
        and cm.role = 'super_admin'
    )
  );
drop policy if exists "users update own branding" on public.user_branding;
create policy "users update own branding" on public.user_branding
  for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Preserve the current company-wide look as the owner's personal starting point.
insert into public.user_branding(company_id,user_id,dashboard_title,dashboard_color)
select cm.company_id,cm.user_id,c.dashboard_title,c.dashboard_color
from public.company_members cm
join public.companies c on c.id=cm.company_id
where cm.role='super_admin'
on conflict(company_id,user_id) do nothing;
