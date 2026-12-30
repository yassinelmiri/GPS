-- Vehicle legal and administrative documents with private file storage.
create table if not exists public.vehicle_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  workspace_owner_id uuid not null references auth.users(id) on delete restrict,
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  category text not null check (category in ('insurance','registration','technical_inspection','permit','other')),
  label text not null check (char_length(trim(label)) between 2 and 120),
  file_path text not null unique,
  file_name text not null,
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png','image/webp')),
  file_size_bytes bigint not null check (file_size_bytes between 1 and 10485760),
  expiry_date date,
  reminder_days smallint[] not null default array[30,15,7]::smallint[],
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vehicle_documents_reminder_days_valid check (
    reminder_days <@ array[1,7,15,30,60,90]::smallint[]
  )
);
create index if not exists vehicle_documents_vehicle_expiry_idx
  on public.vehicle_documents(company_id, vehicle_id, expiry_date);
create index if not exists vehicle_documents_workspace_idx
  on public.vehicle_documents(company_id, workspace_owner_id);

alter table public.vehicle_documents enable row level security;
revoke all on public.vehicle_documents from anon, authenticated;
grant select, insert, delete on public.vehicle_documents to authenticated;

drop policy if exists vehicle_documents_company_access on public.vehicle_documents;
create policy vehicle_documents_company_access on public.vehicle_documents
  for all to authenticated
  using (public.is_company_member(company_id))
  with check (public.is_company_member(company_id));

drop policy if exists vehicle_documents_workspace_isolation on public.vehicle_documents;
create policy vehicle_documents_workspace_isolation on public.vehicle_documents as restrictive
  for all to authenticated
  using (private.can_access_workspace(company_id, workspace_owner_id))
  with check (private.can_access_workspace(company_id, workspace_owner_id));

-- Private bucket: only authorized members of the corresponding admin workspace
-- can upload, download, or delete files. Paths are company/owner/vehicle/file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'vehicle-documents',
  'vehicle-documents',
  false,
  10485760,
  array['application/pdf','image/jpeg','image/png','image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists vehicle_documents_storage_insert on storage.objects;
create policy vehicle_documents_storage_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'vehicle-documents'
    and array_length(storage.foldername(name), 1) = 3
    and private.can_access_workspace(
      split_part(name, '/', 1)::uuid,
      split_part(name, '/', 2)::uuid
    )
  );

drop policy if exists vehicle_documents_storage_select on storage.objects;
create policy vehicle_documents_storage_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'vehicle-documents'
    and array_length(storage.foldername(name), 1) = 3
    and private.can_access_workspace(
      split_part(name, '/', 1)::uuid,
      split_part(name, '/', 2)::uuid
    )
  );

drop policy if exists vehicle_documents_storage_delete on storage.objects;
create policy vehicle_documents_storage_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'vehicle-documents'
    and array_length(storage.foldername(name), 1) = 3
    and private.can_access_workspace(
      split_part(name, '/', 1)::uuid,
      split_part(name, '/', 2)::uuid
    )
  );

comment on table public.vehicle_documents is
  'Private vehicle documents and expiry dates, isolated by administrator workspace.';
