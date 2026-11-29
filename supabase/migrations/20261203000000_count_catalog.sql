-- Beauty Shelf — how many catalogue products match a search (DECISIONS.md D74).
-- Search loads 20 results at a time, so the count in its heading ("SKINCARE · 312") comes
-- from here: the same match as search_catalog, counted.
create or replace function public.count_catalog(
  p_query text,
  p_category public.product_category default null
)
returns int
language sql stable security invoker set search_path = public, extensions as $$
  with terms as (
    select array_agg('%' || replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_') || '%') as pats
    from unnest(regexp_split_to_array(lower(btrim(coalesce(p_query, ''))), '\s+')) t
    where t <> ''
  )
  select count(*)::int
  from products p, terms
  where p.catalog_status = 'active'
    and (p_category is null or p.category = p_category)
    and (terms.pats is null or p.search_text ilike all (terms.pats));
$$;

grant execute on function public.count_catalog(text, public.product_category) to authenticated, anon;
