drop policy if exists "Public can read verified parts" on public.parts_catalog;
create policy "Public can read verified parts with open license"
on public.parts_catalog for select to anon, authenticated
using (
  verification_status='verified'
  and exists (
    select 1 from public.catalog_sources s
    where s.id=parts_catalog.source_id
      and s.enabled=true
      and s.license_status in ('open','licensed')
  )
);

drop policy if exists "Public can read verified part aliases" on public.part_aliases;
create policy "Public can read verified aliases with open license"
on public.part_aliases for select to anon, authenticated
using (
  verification_status='verified'
  and exists (
    select 1 from public.catalog_sources s
    where s.id=part_aliases.source_id
      and s.enabled=true
      and s.license_status in ('open','licensed')
  )
);

drop policy if exists "Public can read verified cross references" on public.part_cross_references;
create policy "Public can read verified cross references with open license"
on public.part_cross_references for select to anon, authenticated
using (
  verification_status='verified'
  and exists (
    select 1 from public.catalog_sources s
    where s.id=part_cross_references.source_id
      and s.enabled=true
      and s.license_status in ('open','licensed')
  )
);

drop policy if exists "Public can read verified fitments" on public.part_fitments;
create policy "Public can read verified fitments with open license"
on public.part_fitments for select to anon, authenticated
using (
  verification_status='verified'
  and exists (
    select 1 from public.catalog_sources s
    where s.id=part_fitments.source_id
      and s.enabled=true
      and s.license_status in ('open','licensed')
  )
);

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
      upper(regexp_replace(translate(coalesce(p_query,''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^A-Za-z0-9]', '', 'g')) as code,
      lower(regexp_replace(
        replace(replace(replace(replace(replace(replace(coalesce(p_query,''), chr(8204), ' '), 'ي','ی'), 'ك','ک'), 'ى','ی'), 'میلنگ','میل لنگ'), 'کاسهنمد','کاسه نمد'),
        '[[:space:][:punct:]]+', ' ', 'g'
      )) as phrase
  ),
  tokens as (
    select array_remove(regexp_split_to_array(q.phrase, '[[:space:]]+'), '') as words from q
  )
  select
    p.id,p.part_type,p.part_name,p.part_code,p.brand,
    p.inner_diameter,p.outer_diameter,p.width,p.dimensions_text,p.vehicle,p.application,
    coalesce(nullif(p.source_name,''),s.display_name),coalesce(nullif(p.source_url,''),s.website_url),
    p.verification_status,
    case
      when p_mode='dimension' then 'تطبیق ابعادی'
      when upper(regexp_replace(translate(coalesce(p.normalized_code,p.part_code,''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^A-Za-z0-9]', '', 'g'))=q.code then 'کد دقیق'
      when p_mode='code' and upper(regexp_replace(translate(coalesce(p.part_code,''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^A-Za-z0-9]', '', 'g')) like q.code||'%' then 'تطبیق پیشوند کد'
      when exists(select 1 from public.part_aliases a where a.part_id=p.id and a.verification_status='verified' and a.normalized_alias=q.code) then 'کد جایگزین تأییدشده'
      when exists(select 1 from public.part_cross_references x where x.part_id=p.id and x.verification_status='verified' and x.normalized_cross_reference=q.code) then 'معادل تأییدشده'
      else 'تطبیق متنی'
    end
  from public.parts_catalog p
  join public.catalog_sources s on s.id=p.source_id and s.enabled=true and s.license_status in ('open','licensed')
  cross join q
  cross join tokens
  cross join lateral (
    select lower(regexp_replace(
      replace(replace(replace(replace(replace(replace(concat_ws(' ',p.part_name,p.part_code,p.brand,p.vehicle,p.application),chr(8204),' '),'ي','ی'),'ك','ک'),'ى','ی'),'میلنگ','میل لنگ'),'کاسهنمد','کاسه نمد'),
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
        upper(regexp_replace(translate(coalesce(p.normalized_code,p.part_code,''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^A-Za-z0-9]', '', 'g'))=q.code
        or upper(regexp_replace(translate(coalesce(p.part_code,''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^A-Za-z0-9]', '', 'g')) like q.code||'%'
        or exists(select 1 from public.part_aliases a where a.part_id=p.id and a.verification_status='verified' and a.normalized_alias=q.code and exists(select 1 from public.catalog_sources a_s where a_s.id=a.source_id and a_s.enabled=true and a_s.license_status in ('open','licensed')))
        or exists(select 1 from public.part_cross_references x where x.part_id=p.id and x.verification_status='verified' and x.normalized_cross_reference=q.code and exists(select 1 from public.catalog_sources x_s where x_s.id=x.source_id and x_s.enabled=true and x_s.license_status in ('open','licensed')))))
      or (p_mode='part' and cardinality(tokens.words)>0 and
        not exists (
          select 1 from unnest(tokens.words) as word
          where position(word in normalized.search_text)=0
        ))
    )
  order by
    case when p_mode='code' and upper(regexp_replace(translate(coalesce(p.normalized_code,p.part_code,''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^A-Za-z0-9]', '', 'g'))=q.code then 0
         when p_mode='code' and upper(regexp_replace(translate(coalesce(p.part_code,''), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789'), '[^A-Za-z0-9]', '', 'g')) like q.code||'%' then 1
         when p_mode='part' and normalized.search_text like '%'||q.phrase||'%' then 0
         else 2 end,
    similarity(p.part_name,q.phrase) desc,
    p.id
  limit 100;
$function$;