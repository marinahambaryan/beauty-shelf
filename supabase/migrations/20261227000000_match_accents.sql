-- Beauty Shelf — search and brand matching without accents or apostrophes.
--
-- "loreal" and "l oreal" find L'Oréal, "creme" finds Crème, "bjork" finds Bjørk; a brand typed
-- without its accents joins the one Beauty Shelf already has. Brands in other alphabets (라운드랩)
-- have a key too: before, theirs was empty and adding one said "Add a brand."

-- Lower case, plain letters, straight apostrophes. The same letters as normalize() in
-- src/domain/duplicates.ts. Korean syllables come apart in NFKD, so NFC puts them back together.
create or replace function public.fold_text(p_text text)
returns text language sql immutable parallel safe set search_path = public as $$
  select replace(replace(replace(
    translate(
      normalize(regexp_replace(normalize(lower(coalesce(p_text, '')), NFKD), '[\u0300-\u036f]', '', 'g'), NFC),
      'øłđðı’‘ʼ`', 'olddi'''''''''),
    'ß', 'ss'), 'æ', 'ae'), 'œ', 'oe');
$$;
revoke all on function public.fold_text(text) from public, anon;
grant execute on function public.fold_text(text) to authenticated, service_role;

create or replace function public.brand_key(p_name text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(public.fold_text(p_name), '[^[:alnum:]]+', '', 'g');
$$;

-- Brand, name and other names, plus the same without apostrophes when there are any ("loreal").
create or replace function public.products_set_search_text()
returns trigger language plpgsql set search_path = public as $$
begin
  select public.fold_text(concat_ws(' ', b.name, new.name, array_to_string(new.other_names, ' ')))
    into new.search_text from public.brands b where b.id = new.brand_id;
  if new.search_text like '%''%' then
    new.search_text := new.search_text || ' ' || replace(new.search_text, '''', '');
  end if;
  return new;
end $$;

create or replace function public.search_patterns(p_query text)
returns text[] language sql immutable set search_path = public as $$
  select array_agg('%' || replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_') || '%')
  from unnest(regexp_split_to_array(btrim(public.fold_text(p_query)), '\s+')) t
  where t <> '';
$$;

create or replace function public.search_catalog(
  p_query text,
  p_category public.product_category default null,
  p_limit int default 30,
  p_offset int default 0
)
returns table (
  product_id uuid, product_name text, brand_name text, category public.product_category,
  image_url text, variant_count int, default_variant_id uuid
)
language sql stable security invoker set search_path = public, extensions as $$
  with terms as (
    select array_agg('%' || replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_') || '%') as pats
    from unnest(regexp_split_to_array(btrim(public.fold_text(p_query)), '\s+')) t
    where t <> ''
  )
  select p.id, p.name, b.name, p.category, p.image_url,
         (select count(*)::int from product_variants v where v.product_id = p.id),
         (select v.id from product_variants v where v.product_id = p.id and v.is_default)
  from products p
  join brands b on b.id = p.brand_id, terms
  where p.catalog_status = 'active'
    and (p_category is null or p.category = p_category)
    and (terms.pats is null or p.search_text ilike all (terms.pats))
  order by b.name, p.name
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$$;

create or replace function public.count_catalog(
  p_query text,
  p_category public.product_category default null
)
returns int
language sql stable security invoker set search_path = public, extensions as $$
  with terms as (
    select array_agg('%' || replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_') || '%') as pats
    from unnest(regexp_split_to_array(btrim(public.fold_text(p_query)), '\s+')) t
    where t <> ''
  )
  select count(*)::int
  from products p, terms
  where p.catalog_status = 'active'
    and (p_category is null or p.category = p_category)
    and (terms.pats is null or p.search_text ilike all (terms.pats));
$$;

-- What's already there, rebuilt by the trigger.
update public.products set name = name;
