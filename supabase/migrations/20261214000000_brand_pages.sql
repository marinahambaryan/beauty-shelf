-- Beauty Shelf — a page for each brand in the admin console (D97).
--
-- A brand keeps its other names (how shops and people spell it: "ANUA", "아누아", "Purito
-- SEOUL"), its own site and the shop pages that list it. Other names count when a product is
-- added (match_brand, ensure_brand), so they join the brand instead of making a second one.
-- Add from the web uses the site and shop pages for the brand. Two brands that are one can be
-- merged: products move over (a product both have is merged into the other's), and the old
-- name becomes one of the other names.

alter table public.brands
  add column if not exists aliases text[] not null default '{}',
  add column if not exists site text,
  add column if not exists shop_pages text[] not null default '{}';

-- The brand whose other names include this one (letters and digits compared; or, for names
-- without Latin letters like 아누아, as written).
create or replace function public.brand_by_alias(p_name text)
returns uuid
language sql stable security definer set search_path = public as $$
  select b.id from public.brands b, unnest(b.aliases) a
   where (public.brand_key(p_name) <> '' and public.brand_key(a) = public.brand_key(p_name))
      or lower(btrim(a)) = lower(btrim(p_name))
   order by b.created_at limit 1;
$$;
revoke all on function public.brand_by_alias(text) from public, anon, authenticated;

create or replace function public.ensure_brand(p_name text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_name = '' then
    raise exception 'brand_required' using errcode = 'P0001', hint = 'Add a brand.';
  end if;
  select b.id into v_id from public.brands b where b.normalized_name = lower(v_name);
  if v_id is null then v_id := public.brand_by_alias(v_name); end if;
  if v_id is null and public.brand_key(v_name) <> '' then
    select b.id into v_id from public.brands b where public.brand_key(b.name) = public.brand_key(v_name) order by b.created_at limit 1;
  end if;
  if v_id is null then
    insert into public.brands (name) values (v_name) on conflict (normalized_name) do nothing returning id into v_id;
    if v_id is null then
      select b.id into v_id from public.brands b where b.normalized_name = lower(v_name);
    end if;
  end if;
  return v_id;
end $$;

create or replace function public.match_brand(p_name text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_key text := public.brand_key(p_name);
  v_id uuid;
begin
  if btrim(coalesce(p_name, '')) = '' then
    raise exception 'brand_required' using errcode = 'P0001', hint = 'Add a brand.';
  end if;
  v_id := public.brand_by_alias(p_name);
  if v_id is null and v_key <> '' then
    select b.id into v_id from public.brands b where public.brand_key(b.name) = v_key order by b.created_at limit 1;
  end if;
  if v_id is null and char_length(v_key) >= 4 then
    select b.id into v_id from public.brands b
     where char_length(public.brand_key(b.name)) >= 4
       and (public.brand_key(b.name) like v_key || '%' or v_key like public.brand_key(b.name) || '%')
     order by abs(char_length(public.brand_key(b.name)) - char_length(v_key)), b.created_at
     limit 1;
  end if;
  return coalesce(v_id, public.ensure_brand(p_name));
end $$;
revoke all on function public.match_brand(text) from public, anon, authenticated;

-- Other names, its site and shop pages. An other name that is another brand's name is refused:
-- merge the two instead.
create or replace function public.admin_save_brand_details(p_id uuid, p_aliases text[], p_site text, p_shop_pages text[])
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_aliases text[];
  v_clash text;
begin
  perform public.assert_admin();
  select name into v_name from public.brands where id = p_id;
  if v_name is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  select coalesce(array_agg(a order by ord), '{}') into v_aliases from (
    select distinct on (lower(btrim(a))) btrim(left(a, 120)) as a, ord
      from unnest(coalesce(p_aliases, '{}')) with ordinality as t(a, ord)
     where btrim(coalesce(a, '')) <> '' and lower(btrim(a)) <> lower(v_name)
     order by lower(btrim(a)), ord
  ) x;
  if cardinality(v_aliases) > 20 then
    raise exception 'too_many_names' using errcode = 'P0001', hint = 'Keep it to 20 other names.';
  end if;
  select b.name into v_clash from public.brands b, unnest(v_aliases) a
   where b.id <> p_id and (b.normalized_name = lower(a) or (public.brand_key(a) <> '' and public.brand_key(b.name) = public.brand_key(a)))
   limit 1;
  if v_clash is not null then
    raise exception 'alias_is_brand' using errcode = 'P0001', hint = v_clash || ' is a brand of its own: merge the two instead.';
  end if;
  update public.brands
     set aliases = v_aliases,
         site = nullif(btrim(left(p_site, 200)), ''),
         shop_pages = coalesce((select array_agg(distinct btrim(left(u, 400))) from unnest(coalesce(p_shop_pages, '{}')) u
                                 where btrim(coalesce(u, '')) ~ '^https://'), '{}')
   where id = p_id;
  perform public.record_admin_action('brand.updated', 'brand', p_id, 'Changed the names and sources of ' || v_name);
end $$;
revoke all on function public.admin_save_brand_details(uuid, text[], text, text[]) from public, anon;
grant execute on function public.admin_save_brand_details(uuid, text[], text, text[]) to authenticated;

-- Two brands that are one. A product both have is merged into the other brand's (its people,
-- shades and reviews move); the rest move over as they are.
create or replace function public.admin_merge_brands(p_from uuid, p_into uuid)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_from public.brands;
  v_into public.brands;
  p record;
  t uuid;
  moved int := 0;
begin
  perform public.assert_admin();
  if p_from = p_into then raise exception 'same_brand' using errcode = '22023', hint = 'Choose another brand.'; end if;
  select * into v_from from public.brands where id = p_from for update;
  select * into v_into from public.brands where id = p_into for update;
  if v_from.id is null or v_into.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;

  for p in select * from public.products where brand_id = p_from loop
    select x.id into t from public.products x where x.brand_id = p_into and lower(x.name) = lower(p.name);
    if t is not null then
      perform public.admin_merge_products(p.id, t);
      -- The archived copy keeps a name of its own under the brand it moves to.
      update public.products set brand_id = p_into, name = left(p.name, 180) || ' (merged ' || left(p.id::text, 4) || ')' where id = p.id;
    else
      update public.products set brand_id = p_into where id = p.id;
    end if;
    moved := moved + 1;
  end loop;

  update public.brands
     set aliases = (select coalesce(array_agg(distinct a), '{}') from unnest(v_into.aliases || v_from.aliases || array[v_from.name]) a
                     where lower(btrim(a)) <> lower(v_into.name)),
         site = coalesce(v_into.site, v_from.site),
         shop_pages = (select coalesce(array_agg(distinct u), '{}') from unnest(v_into.shop_pages || v_from.shop_pages) u)
   where id = p_into;
  delete from public.brands where id = p_from;
  perform public.record_admin_action('brand.merged', 'brand', p_into, 'Merged ' || v_from.name || ' into ' || v_into.name);
  return moved;
end $$;
revoke all on function public.admin_merge_brands(uuid, uuid) from public, anon;
grant execute on function public.admin_merge_brands(uuid, uuid) to authenticated;
