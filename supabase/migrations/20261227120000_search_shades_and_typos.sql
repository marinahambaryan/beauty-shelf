-- Beauty Shelf — search finds shades and every way to say sunscreen, and can correct a typo (D129).
--
-- find_text is what Search looks in: search_text (brand, name, other names) plus the shades. It is
-- a column of its own because the admin's duplicate checks compare search_text as a whole, and a
-- long list of shades would make every product look different.

create extension if not exists fuzzystrmatch with schema extensions;
-- Supabase has this already; correct_search runs as the person searching and needs it.
grant usage on schema extensions to authenticated, service_role;

alter table public.products add column if not exists find_text text not null default '';

-- As in 20261227100848_search_joined_brands.sql, plus find_text.
create or replace function public.products_set_search_text()
returns trigger language plpgsql set search_path = public as $$
declare
  v_brand text;
begin
  select b.name, public.fold_text(concat_ws(' ', b.name, new.name, array_to_string(new.other_names, ' ')))
    into v_brand, new.search_text from public.brands b where b.id = new.brand_id;
  if new.search_text like '%''%' then
    new.search_text := new.search_text || ' ' || replace(new.search_text, '''', '');
  end if;
  if position(public.brand_key(v_brand) in new.search_text) = 0 then
    new.search_text := new.search_text || ' ' || public.brand_key(v_brand);
  end if;
  -- A label that is neither shade nor size is an older shade. Sizes stay out: "50" is not a product.
  new.find_text := concat_ws(' ', new.search_text, (
    select public.fold_text(string_agg(coalesce(v.shade_name, v.label), ' ' order by v.sort_order, v.id))
      from public.product_variants v
     where v.product_id = new.id and (v.shade_name is not null or (v.size_label is null and v.label is not null))));
  return new;
end $$;

-- A shade added, renamed, moved to another product or removed: that product's find_text again.
create or replace function public.product_variants_find_text()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op <> 'INSERT' then
    update public.products set name = name where id = old.product_id;
  end if;
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and new.product_id <> old.product_id) then
    update public.products set name = name where id = new.product_id;
  end if;
  return null;
end $$;
revoke all on function public.product_variants_find_text() from public, anon, authenticated;

drop trigger if exists product_variants_find_text on public.product_variants;
create trigger product_variants_find_text
  after insert or delete or update of label, shade_name, size_label, product_id on public.product_variants
  for each row execute function public.product_variants_find_text();

-- What's already there, rebuilt by the trigger.
update public.products set name = name;
create index if not exists products_find_text_idx on public.products using gin (find_text extensions.gin_trgm_ops);

-- The words of a search as patterns that all have to match. "Sun cream", "suncream", "sunblock"
-- and "sun screen" are one thing, sunscreen: they are taken out, and `sun` says they were there.
create or replace function public.search_parts(p_query text, out pats text[], out literal text[], out sun boolean)
language sql immutable set search_path = public as $$
  with q as (select btrim(public.fold_text(p_query)) as t),
  s as (select t, t ~ '\msun[ -]?(cream|screen|block)s?\M' as sun,
               regexp_replace(t, '\msun[ -]?(cream|screen|block)s?\M', ' ', 'g') as rest from q),
  esc as (select sun,
    (select array_agg('%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%')
       from unnest(regexp_split_to_array(rest, '\s+')) w where w <> '') as pats,
    (select array_agg('%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%')
       from unnest(regexp_split_to_array(t, '\s+')) w where w <> '') as literal from s)
  select esc.pats, esc.literal, esc.sun from esc;
$$;

-- Is this product a sunscreen? By name, or by a sun-care SPF on something for skin or body.
create or replace function public.is_sunscreen(p_text text, p_category public.product_category)
returns boolean language sql immutable set search_path = public as $$
  select p_text ~ '\msun[ -]?(screen|block)|\msuncream|\msun\M.*\mcream'
      or (p_category in ('skincare', 'body') and p_text ~ '\mspf ?(30|40|45|50|60|70|80|90|100)');
$$;

create or replace function public.search_catalog(
  p_query text,
  p_category public.product_category default null,
  p_limit int default 30,
  p_offset int default 0
)
returns table (product_id uuid, product_name text, brand_name text, category public.product_category,
               image_url text, variant_count int, default_variant_id uuid)
language sql stable set search_path = public, extensions as $$
  select p.id, p.name, b.name, p.category, p.image_url,
         (select count(*)::int from product_variants v where v.product_id = p.id),
         (select v.id from product_variants v where v.product_id = p.id and v.is_default)
  from products p
  join brands b on b.id = p.brand_id, search_parts(p_query) s
  where p.catalog_status = 'active'
    and (p_category is null or p.category = p_category)
    and (s.pats is null or p.find_text ilike all (s.pats))
    and (not s.sun or is_sunscreen(p.find_text, p.category))
  -- What you typed in the brand or name comes before a shade called that.
  order by (s.literal is null or p.search_text ilike all (s.literal)) desc, b.name, p.name, p.id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0);
$$;

create or replace function public.count_catalog(p_query text, p_category public.product_category default null)
returns int language sql stable set search_path = public, extensions as $$
  select count(*)::int
  from products p, search_parts(p_query) s
  where p.catalog_status = 'active'
    and (p_category is null or p.category = p_category)
    and (s.pats is null or p.find_text ilike all (s.pats))
    and (not s.sun or is_sunscreen(p.find_text, p.category));
$$;

-- For a search that found nothing: the same words with the misspelled ones put right, from the
-- words of the catalogue you can see. "niacinimide serum" gives "niacinamide serum". A word that is
-- in the catalogue is left alone, so this never swaps something real for something else. Null when a
-- word is close to nothing, or when nothing was misspelled.
create or replace function public.correct_search(p_query text)
returns text language plpgsql stable set search_path = public, extensions as $$
declare
  v_words text[] := (regexp_split_to_array(btrim(public.fold_text(left(p_query, 200))), '\s+'))[1:8];
  v_all text[];
  v_word text;
  v_found text;
  v_out text[] := '{}';
  v_changed boolean := false;
begin
  foreach v_word in array v_words loop
    if exists (select 1 from products p where p.catalog_status = 'active'
                and p.find_text ilike '%' || replace(replace(replace(v_word, '\', '\\'), '%', '\%'), '_', '\_') || '%') then
      v_out := v_out || v_word;
      continue;
    end if;
    -- Short words and numbers are too close to too many others.
    if char_length(v_word) not between 4 and 40 or v_word ~ '[0-9]' then return null; end if;
    if v_all is null then
      select array_agg(w) into v_all
        from products p, regexp_split_to_table(p.find_text, '[^[:alnum:]]+') w
       where p.catalog_status = 'active' and char_length(w) between 4 and 40 and w !~ '[0-9]';
    end if;
    select w into v_found from (
      select w, count(*) as n, levenshtein(w, v_word) as off
        from unnest(v_all) w
       where abs(char_length(w) - char_length(v_word)) <= 2
       group by w) c
     -- One letter off, or two in a long word ("laniege").
     where off <= case when char_length(v_word) >= 7 then 2 else 1 end
     order by off, n desc, w limit 1;
    if v_found is null then return null; end if;
    v_out := v_out || v_found;
    v_changed := true;
  end loop;
  return case when v_changed then array_to_string(v_out, ' ') end;
end $$;

revoke all on function public.search_parts(text), public.is_sunscreen(text, public.product_category), public.correct_search(text) from public, anon;
grant execute on function public.search_parts(text), public.is_sunscreen(text, public.product_category), public.correct_search(text) to authenticated, service_role;
