-- Normalize provenance for legacy verified records and preserve per-record citations.
insert into public.catalog_sources(
 slug,display_name,website_url,source_type,access_method,license_status,notes,enabled
) values
 ('s2b-bearing-catalog','S2B – Light Vehicle Bearing Catalog','https://s2bbearing.com/wp-content/uploads/2021/05/sabok.pdf','manufacturer_catalog','public_pdf','review_required','Publicly referenced bearing catalog used for 85 legacy records. Redistribution rights have not been independently confirmed; retain record-level source links.','true'),
 ('skt-din625-bearing-table','SKT – DIN 625 Bearing Dimension Table','https://www.skt-gmbh.de/wp-content/uploads/2025/10/Dimensions-table-DIN-625_SKT_.pdf','manufacturer_catalog','public_pdf','review_required','Publicly referenced DIN 625 dimension table used for 35 legacy records. Redistribution rights have not been independently confirmed; retain record-level source links.','true'),
 ('isatec-iran-auto-parts','Isatec – Iranian Automotive Parts Catalog','https://isatec.ir/product-category/car-spare-parts/ikco-s-p/page/59/','vehicle_catalog','web_catalog','review_required','Publicly referenced automotive parts catalog used for legacy vehicle application records. Redistribution rights have not been independently confirmed.','true'),
 ('koda-oil-seal-catalog','KODA – Automotive Oil Seal Application Catalog','https://www.kodaseal.com/oil-seal/iranian-car-oil-seals/','manufacturer_catalog','web_catalog','review_required','Publicly referenced oil seal application catalog used for legacy vehicle application records. Redistribution rights have not been independently confirmed.','true')
on conflict(slug) do update set
 display_name=excluded.display_name,
 website_url=excluded.website_url,
 source_type=excluded.source_type,
 access_method=excluded.access_method,
 license_status=excluded.license_status,
 notes=excluded.notes,
 enabled=true;

update public.parts_catalog p
set source_id=s.id
from public.catalog_sources s
where p.source_id is null
  and p.verification_status in ('verified','rejected')
  and s.slug=case
    when p.source_name like 'کاتالوگ رسمی NOK%' then 'nok'
    when p.source_name like 'کاتالوگ S2B%' then 's2b-bearing-catalog'
    when p.source_name like 'جدول ابعادی DIN 625%' then 'skt-din625-bearing-table'
    when p.source_name like 'کاتالوگ فنی Schaeffler%' then 'schaeffler-fag'
    when p.source_name like 'کاتالوگ قطعات ایساکو%' then 'isatec-iran-auto-parts'
    when p.source_name like '%KODA%' then 'koda-oil-seal-catalog'
    when p.source_name='کاتالوگ رسمی SKF' then 'skf'
    when p.source_name='کاتالوگ رسمی NSK' then 'nsk'
    else null
  end;

-- Bank Midya: prevent unrelated fuzzy matches in part-name search.
-- Requires every normalized query token to be present in part name, code, brand,
-- vehicle, or application. This avoids returning a Peugeot part for a Maxima query.
create or replace function public.search_parts_catalog(
  p_mode text,
  p_query text default '',
  p_inner numeric default null,
  p_outer numeric default null,
  p_width numeric default null,
  p_part_type text default null
)
returns table(
  id bigint,
  part_type text,
  part_name text,
  part_code text,
  brand text,
  inner_diameter numeric,
  outer_diameter numeric,
  width numeric,
  dimensions_text text,
  vehicle text,
  application text,
  source_name text,
  source_url text,
  verification_status text,
  match_reason text
)
language sql
stable
set search_path to 'public','extensions'
as $function$
  with q as (
    select
      upper(regexp_replace(coalesce(p_query,''), '[^A-Za-z0-9]', '', 'g')) as code,
      lower(regexp_replace(
        replace(replace(replace(replace(coalesce(p_query,''), chr(8204), ' '), 'ي','ی'), 'ك','ک'), 'ى','ی'),
        '[[:space:][:punct:]]+', ' ', 'g'
      )) as phrase
  ),
  tokens as (
    select array_remove(regexp_split_to_array(q.phrase, '\s+'), '') as words from q
  )
  select
    p.id,p.part_type,p.part_name,p.part_code,p.brand,
    p.inner_diameter,p.outer_diameter,p.width,p.dimensions_text,p.vehicle,p.application,
    coalesce(nullif(p.source_name,''),s.display_name),coalesce(nullif(p.source_url,''),s.website_url),
    p.verification_status,
    case
      when p_mode='dimension' then 'تطبیق ابعادی'
      when upper(regexp_replace(coalesce(p.normalized_code,p.part_code,''), '[^A-Za-z0-9]', '', 'g'))=q.code then 'کد دقیق'
      when p_mode='code' and upper(regexp_replace(coalesce(p.part_code,''), '[^A-Za-z0-9]', '', 'g')) like q.code||'%' then 'تطبیق پیشوند کد'
      when exists(select 1 from public.part_aliases a where a.part_id=p.id and a.verification_status='verified' and a.normalized_alias=q.code) then 'کد جایگزین تأییدشده'
      when exists(select 1 from public.part_cross_references x where x.part_id=p.id and x.verification_status='verified' and x.normalized_cross_reference=q.code) then 'معادل تأییدشده'
      else 'تطبیق متنی'
    end
  from public.parts_catalog p
  left join public.catalog_sources s on s.id=p.source_id
  cross join q
  cross join tokens
  cross join lateral (
    select lower(regexp_replace(
      replace(replace(replace(replace(concat_ws(' ',p.part_name,p.part_code,p.brand,p.vehicle,p.application),chr(8204),' '),'ي','ی'),'ك','ک'),'ى','ی'),
      '[[:space:][:punct:]]+',' ','g'
    )) as search_text
  ) normalized
  where p.verification_status='verified'
    and (p_part_type is null or p_part_type='' or
      (p_part_type='بلبرینگ' and p.part_type in ('بلبرینگ','بلبرینگ یونیت')) or
      p.part_type=p_part_type)
    and (
      (p_mode='dimension' and (p_inner is null or p.inner_diameter=p_inner)
        and (p_outer is null or p.outer_diameter=p_outer)
        and (p_width is null or p.width=p_width))
      or (p_mode='code' and (
        upper(regexp_replace(coalesce(p.normalized_code,p.part_code,''), '[^A-Za-z0-9]', '', 'g'))=q.code
        or upper(regexp_replace(coalesce(p.part_code,''), '[^A-Za-z0-9]', '', 'g')) like q.code||'%'
        or exists(select 1 from public.part_aliases a where a.part_id=p.id and a.verification_status='verified' and a.normalized_alias=q.code)
        or exists(select 1 from public.part_cross_references x where x.part_id=p.id and x.verification_status='verified' and x.normalized_cross_reference=q.code)))
      or (p_mode='part' and cardinality(tokens.words)>0 and
        not exists (
          select 1 from unnest(tokens.words) as word
          where position(word in normalized.search_text)=0
        ))
    )
  order by
    case when p_mode='code' and upper(regexp_replace(coalesce(p.normalized_code,p.part_code,''), '[^A-Za-z0-9]', '', 'g'))=q.code then 0
         when p_mode='code' and upper(regexp_replace(coalesce(p.part_code,''), '[^A-Za-z0-9]', '', 'g')) like q.code||'%' then 1
         when p_mode='part' and normalized.search_text like '%'||q.phrase||'%' then 0
         else 2 end,
    similarity(p.part_name,q.phrase) desc,
    p.id
  limit 100;
$function$;

