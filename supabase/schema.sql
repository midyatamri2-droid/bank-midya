-- BANK MIDYA: initial Supabase schema
-- Run this in Supabase SQL Editor. Never put the service_role key in the website.
create extension if not exists pgcrypto;

create table if not exists public.parts (
  id uuid primary key default gen_random_uuid(),
  vehicle text not null default 'عمومی',
  part_name text not null,
  part_type text not null check (part_type in ('بلبرینگ','رولبرینگ','کف‌گرد','کاسه‌نمد','بلبرینگ یونیت')),
  dimension_d numeric,
  dimension_D numeric,
  dimension_b numeric,
  display_dimensions text,
  part_code text,
  brand text,
  source_name text,
  source_url text,
  is_verified boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists parts_vehicle_idx on public.parts (vehicle);
create index if not exists parts_type_idx on public.parts (part_type);
create index if not exists parts_code_idx on public.parts using gin (to_tsvector('simple', coalesce(part_code,'')));
create index if not exists parts_name_search_idx on public.parts using gin (to_tsvector('simple', coalesce(vehicle,'') || ' ' || coalesce(part_name,'')));

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists parts_updated_at on public.parts;
create trigger parts_updated_at before update on public.parts
for each row execute function public.set_updated_at();

alter table public.parts enable row level security;

-- Anyone may read the public catalogue.
drop policy if exists "Public can read parts" on public.parts;
create policy "Public can read parts" on public.parts
for select using (true);

-- Only authenticated users explicitly marked as admins in app_metadata may write.
drop policy if exists "Admins can insert parts" on public.parts;
create policy "Admins can insert parts" on public.parts
for insert to authenticated
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can update parts" on public.parts;
create policy "Admins can update parts" on public.parts
for update to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can delete parts" on public.parts;
create policy "Admins can delete parts" on public.parts
for delete to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- For admin access: create a Supabase Auth user, then set app_metadata.role = 'admin'
-- from Supabase dashboard / trusted server-side admin API. Never expose service_role.
