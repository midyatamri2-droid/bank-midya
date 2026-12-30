-- Preserve the exact duplicate for audit but exclude it from verified search.
update public.parts_catalog duplicate_row
set verification_status='rejected',
    technical_notes=concat_ws(E'\n',nullif(duplicate_row.technical_notes,''),'Exact duplicate of catalog record 64; retained for audit and excluded from public search.')
where duplicate_row.id=109
  and duplicate_row.verification_status='verified'
  and exists(
    select 1 from public.parts_catalog canonical
    where canonical.id=64
      and canonical.part_type=duplicate_row.part_type
      and canonical.part_code is not distinct from duplicate_row.part_code
      and canonical.part_name=duplicate_row.part_name
      and canonical.brand is not distinct from duplicate_row.brand
      and canonical.vehicle is not distinct from duplicate_row.vehicle
      and canonical.application is not distinct from duplicate_row.application
      and canonical.inner_diameter is not distinct from duplicate_row.inner_diameter
      and canonical.outer_diameter is not distinct from duplicate_row.outer_diameter
      and canonical.width is not distinct from duplicate_row.width
      and canonical.source_name is not distinct from duplicate_row.source_name
      and canonical.source_url is not distinct from duplicate_row.source_url
  );

-- Keep the earlier unreviewed source record for audit, but point to the canonical open source record.
update public.catalog_sources
set license_status='open',
    enabled=false,
    notes='Superseded by canonical source record id 14 after the source download page confirmed the list is free to download and free to pass on. 908 new dimension rows are stored under the canonical source. This unused placeholder is retained for audit.'
where id=15
  and slug='huafluor-standard-oil-seal-dimensions'
  and not exists(select 1 from public.parts_catalog where source_id=15);
