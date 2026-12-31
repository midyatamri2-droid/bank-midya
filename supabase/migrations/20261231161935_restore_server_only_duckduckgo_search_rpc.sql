-- Restore the DuckDuckGo proxy for server-side Edge Function use only.
-- The browser-facing anon/authenticated roles cannot execute this RPC.
grant usage on schema private to service_role;
grant select, insert, update on table private.web_search_cache to service_role;

create or replace function public.search_web_ddg(p_query_encoded text)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = pg_catalog, public, extensions, private, pg_temp
as $function$
declare
  cached_results jsonb;
  response extensions.http_response;
  found_results jsonb;
begin
  if p_query_encoded is null
     or length(p_query_encoded) > 1200
     or p_query_encoded !~ '^[A-Za-z0-9%._~!()*''-]+$' then
    return '[]'::jsonb;
  end if;

  select c.results into cached_results
  from private.web_search_cache c
  where c.query_encoded = p_query_encoded
    and c.fetched_at > now() - interval '30 minutes';

  if found then
    return cached_results;
  end if;

  response := extensions.http_get('https://html.duckduckgo.com/html/?q=' || p_query_encoded);
  if response.status <> 200 or response.content is null then
    return '[]'::jsonb;
  end if;

  with links as (
    select ord, m[1] as href, m[2] as title
    from regexp_matches(
      response.content,
      '<a rel="nofollow" class="result__a" href="([^"]+)">([^<]+)</a>',
      'g'
    ) with ordinality as x(m, ord)
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'title', left(regexp_replace(regexp_replace(title, '<[^>]*>', '', 'g'), '&amp;', '&', 'g'), 240),
        'url', case when href like '//%' then 'https:' || replace(href, '&amp;', '&') else replace(href, '&amp;', '&') end,
        'snippet', ''
      ) order by ord
    ) filter (where ord <= 8),
    '[]'::jsonb
  ) into found_results
  from links;

  insert into private.web_search_cache(query_encoded, results, fetched_at)
  values (p_query_encoded, coalesce(found_results, '[]'::jsonb), now())
  on conflict (query_encoded) do update
    set results = excluded.results, fetched_at = excluded.fetched_at;

  return coalesce(found_results, '[]'::jsonb);
end;
$function$;

revoke all on function public.search_web_ddg(text) from public, anon, authenticated;
grant execute on function public.search_web_ddg(text) to service_role;
