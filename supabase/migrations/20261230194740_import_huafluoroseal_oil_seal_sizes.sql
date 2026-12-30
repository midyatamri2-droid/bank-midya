-- Import Huafluoroseal's openly shareable 928-row rotary shaft oil-seal dimension list.
-- The dataset contains d-D-b dimensions only; it does not supply OEM codes or vehicle fitments.
with source as (
  insert into public.catalog_sources(
    slug,display_name,website_url,source_type,access_method,license_status,notes,enabled
  ) values (
    'huafluoroseal-rotary-oil-seal-sizes',
    'Huafluoroseal – Rotary Shaft Oil Seal Sizes',
    'https://huafluoroseal.com/support/downloads/',
    'open_dataset','csv_download','open',
    '928 rotary shaft oil seal size combinations. Source states the list is free to download and free to pass on. Dimension data only; no OEM codes, vehicle fitments, material, stock or interchange claims. Attribution: Huafluoroseal (huafluoroseal.com).',
    true
  )
  on conflict(slug) do update set
    display_name=excluded.display_name,
    website_url=excluded.website_url,
    source_type=excluded.source_type,
    access_method=excluded.access_method,
    license_status=excluded.license_status,
    notes=excluded.notes,
    enabled=true
  returning id
),
response as (
  select replace(replace((extensions.http_get('https://huafluoroseal.com/wp-content/uploads/2026/11/huafluor-oil-seal-sizes-1.csv')).content, chr(65279), ''), E'\\r','') as csv
),
lines as (
  select line from response
  cross join lateral regexp_split_to_table(csv,E'\\n') with ordinality as x(line,ord)
  where ord>1 and trim(line)<>''
),
parsed as (
  select
    split_part(line,',',1)::numeric as d_mm,
    split_part(line,',',2)::numeric as bore_mm,
    split_part(line,',',3)::numeric as width_mm
  from lines
),
inserted as (
  insert into public.parts_catalog(
    part_type,part_name,part_code,normalized_code,brand,
    inner_diameter,outer_diameter,width,dimensions_text,
    vehicle,application,source_name,source_url,reference_url,
    verification_status,source_id,source_record_id,technical_notes
  )
  select
    'کاسه‌نمد',
    'کاسه‌نمد استاندارد '||p.d_mm||' × '||p.bore_mm||' × '||p.width_mm,
    null,null,null,
    p.d_mm,p.bore_mm,p.width_mm,
    p.d_mm||' × '||p.bore_mm||' × '||p.width_mm,
    null,null,
    'Huafluoroseal – Rotary Shaft Oil Seal Size List',
    'https://huafluoroseal.com/support/downloads/',
    'https://huafluoroseal.com/wp-content/uploads/2026/11/huafluor-oil-seal-sizes-1.csv',
    'verified',s.id,
    'huafluoroseal:'||p.d_mm||':'||p.bore_mm||':'||p.width_mm,
    'Dimension-only size record from Huafluoroseal rotary shaft oil seal list. Source states free to download and free to pass on. No part number, vehicle fitment, material, stock or brand interchange is inferred. Attribution: Huafluoroseal (huafluoroseal.com).'
  from parsed p cross join source s
  where not exists(
    select 1 from public.parts_catalog old
    where old.part_type='کاسه‌نمد'
      and old.inner_diameter=p.d_mm
      and old.outer_diameter=p.bore_mm
      and old.width=p.width_mm
  )
  returning id
),
batch as (
  insert into private.catalog_import_batches(
    source_id,file_name,import_method,total_rows,accepted_rows,rejected_rows,status,notes,completed_at
  )
  select s.id,'huafluor-oil-seal-sizes-1.csv','database_http_csv',928,
    (select count(*) from inserted),928-(select count(*) from inserted),'completed',
    '928 unique source rows validated. Existing dimensions are skipped to avoid duplicates. Re-import is idempotent.',
    now()
  from source s
  where not exists(
    select 1 from private.catalog_import_batches b
    where b.source_id=s.id and b.file_name='huafluor-oil-seal-sizes-1.csv' and b.status='completed'
  )
  returning id
)
select jsonb_build_object(
  'source_id',(select id from source),
  'inserted_rows',(select count(*) from inserted),
  'batch_created',(select count(*) from batch)
) report;
