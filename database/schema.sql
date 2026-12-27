-- BANK MIDYA initial PostgreSQL schema
-- Apply only to a new project database after reviewing provider-specific auth integration.
create extension if not exists pgcrypto;

create type public.user_role as enum ('customer', 'reviewer', 'admin');
create type public.catalog_status as enum ('draft', 'needs_review', 'approved', 'archived');
create type public.subscription_status as enum ('pending', 'active', 'expired', 'canceled', 'refunded');
create type public.payment_status as enum ('initiated', 'pending', 'verified', 'failed', 'refunded');

create table public.users (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  phone_e164 text unique,
  display_name text,
  role public.user_role not null default 'customer',
  status text not null default 'active' check (status in ('active','blocked')),
  created_at timestamptz not null default now()
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code in ('monthly','annual')),
  name text not null,
  duration_days integer not null check (duration_days > 0),
  price_irr bigint not null check (price_irr >= 0),
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  plan_id uuid not null references public.plans(id),
  status public.subscription_status not null default 'pending',
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index subscriptions_user_status_idx on public.subscriptions(user_id, status, ends_at desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  subscription_id uuid not null references public.subscriptions(id),
  gateway text not null,
  amount_irr bigint not null check (amount_irr > 0),
  status public.payment_status not null default 'initiated',
  authority text unique,
  reference text,
  verified_at timestamptz,
  raw_callback jsonb,
  created_at timestamptz not null default now()
);
create index payments_subscription_idx on public.payments(subscription_id, created_at desc);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  make text not null,
  model text not null,
  generation text,
  year_from integer,
  year_to integer,
  engine text,
  market text,
  created_at timestamptz not null default now()
);
create index vehicles_lookup_idx on public.vehicles(make, model, generation);

create table public.catalog_records (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('bearing','roller_bearing','thrust_bearing','oil_seal','other')),
  part_name text not null,
  manufacturer_code text,
  d_mm numeric(10,3),
  D_mm numeric(10,3),
  B_mm numeric(10,3),
  vehicle_id uuid references public.vehicles(id),
  fitment_notes text,
  status public.catalog_status not null default 'draft',
  created_by uuid references public.users(id),
  reviewed_by uuid references public.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (d_mm is null or d_mm >= 0),
  check (D_mm is null or D_mm >= 0),
  check (B_mm is null or B_mm >= 0),
  check (status <> 'approved' or reviewed_at is not null)
);
create index catalog_status_category_idx on public.catalog_records(status, category);
create index catalog_code_idx on public.catalog_records(manufacturer_code);
create index catalog_dimensions_idx on public.catalog_records(d_mm, D_mm, B_mm);
create index catalog_name_idx on public.catalog_records using gin (to_tsvector('simple', part_name));

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  catalog_record_id uuid not null references public.catalog_records(id) on delete cascade,
  source_name text not null,
  source_url text,
  document_reference text,
  evidence_notes text,
  reviewed_by uuid references public.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index sources_record_idx on public.sources(catalog_record_id);

create table public.catalog_audit (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.catalog_records(id),
  actor_id uuid references public.users(id),
  action text not null,
  before_json jsonb,
  after_json jsonb,
  created_at timestamptz not null default now()
);
create index catalog_audit_record_idx on public.catalog_audit(record_id, created_at desc);

-- NOTE: Production access policies, privileged roles, auth triggers, payment verification
-- and subscription activation must be implemented in the chosen backend before launch.
-- Do not expose this schema through an unauthenticated write API.
