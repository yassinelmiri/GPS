-- Invoice templates and seller identity snapshot (logo and business details).
alter table public.invoices
  add column if not exists template_key text not null default 'gps'
    check (template_key in ('gps','rental','service')),
  add column if not exists seller_name text,
  add column if not exists seller_address text,
  add column if not exists seller_phone text,
  add column if not exists seller_tax_id text,
  add column if not exists seller_logo_url text,
  add column if not exists seller_color text not null default '#2563eb';
