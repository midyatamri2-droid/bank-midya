-- Link every structured vehicle fitment to the source of its exact catalog part.
update public.part_fitments f
set source_id=p.source_id
from public.parts_catalog p
where f.part_id=p.id
  and f.source_id is null
  and p.source_id is not null;
