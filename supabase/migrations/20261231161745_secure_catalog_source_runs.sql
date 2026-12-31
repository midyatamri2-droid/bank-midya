-- Keep source-ingestion run telemetry server-side only.
alter table public.catalog_source_runs enable row level security;
revoke all on table public.catalog_source_runs from public, anon, authenticated;
grant all on table public.catalog_source_runs to service_role;
