-- Beauty Shelf — one spelling per brand, and short names flagged for admins (DECISIONS.md D82).
--
-- A brand typed another way ("roundlab", "Purito" for "Purito Seoul") joins the brand Beauty
-- Shelf already has, under its spelling, instead of becoming a second brand; the person's own
-- entry takes that spelling too. A product still only joins an existing one with the same name
-- (any case): if someone said a suggested product wasn't theirs, it isn't merged into it.
-- A product added with only a product type for a name ("toner") is flagged for admins.

alter table public.catalog_submissions add column if not exists short_name boolean not null default false;

-- Letters and digits only, lower case: "Dr. Jart+" → "drjart".
create or replace function public.brand_key(p_name text)
returns text language sql immutable as $$
  select regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', '', 'g');
$$;

-- The brand Beauty Shelf already has for this name, written any way, or a new one.
create or replace function public.match_brand(p_name text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_key text := public.brand_key(p_name);
  v_id uuid;
begin
  if v_key = '' then
    raise exception 'brand_required' using errcode = 'P0001', hint = 'Add a brand.';
  end if;
  select b.id into v_id from public.brands b where public.brand_key(b.name) = v_key
   order by b.created_at limit 1;
  if v_id is null and char_length(v_key) >= 4 then
    -- One is the other's start: "purito" and "puritoseoul". The closest length wins.
    select b.id into v_id from public.brands b
     where char_length(public.brand_key(b.name)) >= 4
       and (public.brand_key(b.name) like v_key || '%' or v_key like public.brand_key(b.name) || '%')
     order by abs(char_length(public.brand_key(b.name)) - char_length(v_key)), b.created_at
     limit 1;
  end if;
  return coalesce(v_id, public.ensure_brand(p_name));
end $$;
revoke all on function public.match_brand(text) from public, anon, authenticated;

drop function if exists public.add_to_catalogue(uuid, jsonb, boolean, text[], text);
create or replace function public.add_to_catalogue(
  p_personal_product_id uuid,
  p_links jsonb default null,
  p_share_photo boolean default null,
  p_page_image_urls text[] default null,
  p_barcode text default null,
  p_short_name boolean default false
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  p public.personal_products;
  v_brand uuid;
  v_brand_name text;
  v_product uuid;
  v_variant uuid;
  v_new boolean := false;
  v_label text;
  v_barcode text := case when p_barcode ~ '^[0-9]{8,14}$' then p_barcode end;
  v_photo text;
  v_images text[];
  l jsonb;
  v_url text;
  v_shop text;
  v_links int := 0;
begin
  select * into p from public.personal_products
   where id = p_personal_product_id and user_id = auth.uid();
  if p.id is null then
    raise exception 'product not found' using errcode = 'P0002';
  end if;
  if p.linked_variant_id is not null then
    select v.product_id into v_product from public.product_variants v where v.id = p.linked_variant_id;
    return v_product;
  end if;
  if (select count(*) from public.catalog_submissions s
       where s.user_id = auth.uid() and s.added_directly and s.created_at > now() - interval '1 day') >= 40 then
    raise exception 'too_many_added' using errcode = 'P0001',
      hint = 'You added a lot today. It''s in your products; try adding it to Beauty Shelf tomorrow.';
  end if;

  v_brand := public.match_brand(p.brand_name);
  select b.name into v_brand_name from public.brands b where b.id = v_brand;
  -- Their entry reads like everyone else's: "Round Lab", not "roundlab".
  if v_brand_name is distinct from p.brand_name then
    update public.personal_products set brand_name = v_brand_name where id = p.id;
  end if;

  select pr.id into v_product from public.products pr
   where pr.brand_id = v_brand and lower(pr.name) = lower(btrim(p.name))
   order by (pr.catalog_status = 'active') desc, pr.created_at
   limit 1;
  if v_product is null then
    insert into public.products (brand_id, name, category)
    values (v_brand, btrim(p.name), p.category)
    on conflict (brand_id, name) do nothing
    returning id into v_product;
    if v_product is null then
      select pr.id into v_product from public.products pr where pr.brand_id = v_brand and pr.name = btrim(p.name);
    else
      v_new := true;
    end if;
  end if;

  v_label := nullif(btrim(p.variant_label), '');
  if v_label is not null then
    select v.id into v_variant from public.product_variants v
     where v.product_id = v_product and lower(v.label) = lower(v_label);
    if v_variant is null then
      insert into public.product_variants (product_id, label, shade_name, size_label, sort_order, barcode)
      values (v_product, v_label, p.shade_name, p.size_label,
              coalesce((select max(sort_order) + 1 from public.product_variants where product_id = v_product), 1),
              case when not exists (select 1 from public.product_variants x where x.barcode = v_barcode) then v_barcode end)
      returning id into v_variant;
    end if;
  else
    select v.id into v_variant from public.product_variants v where v.product_id = v_product and v.is_default;
    if v_variant is null then
      insert into public.product_variants (product_id, is_default, barcode)
      values (v_product, true,
              case when not exists (select 1 from public.product_variants x where x.barcode = v_barcode) then v_barcode end)
      returning id into v_variant;
    end if;
  end if;

  if jsonb_typeof(p_links) = 'array' then
    for l in select * from jsonb_array_elements(p_links) loop
      exit when v_links >= 3;
      v_url := btrim(l->>'url');
      v_shop := btrim(l->>'shop');
      continue when v_url is null or v_url !~ '^https://[^\s/]+\.[^\s/]+' or char_length(v_url) > 2000;
      continue when v_shop is null or char_length(v_shop) not between 1 and 80;
      insert into public.product_links (product_id, url, shop, sort_order)
      values (v_product, v_url, v_shop,
              coalesce((select max(sort_order) + 1 from public.product_links where product_id = v_product), 0))
      on conflict (product_id, url) do nothing;
      v_links := v_links + 1;
    end loop;
  end if;

  select array_agg(u) into v_images
    from (select u from unnest(coalesce(p_page_image_urls, '{}')) u
           where u ~* '^https?://' and char_length(u) <= 2000 limit 6) x;
  v_photo := case when p.image_from_shop then null else p.image_path end;

  insert into public.catalog_submissions
    (user_id, personal_product_id, brand_name, name, category, variant_label, image_path,
     source_url, page_image_urls, barcode, photo_shared, status, reviewed_at, product_id, variant_id,
     added_directly, new_product, short_name)
  values (p.user_id, p.id, v_brand_name, p.name, p.category, p.variant_label, v_photo,
          p.source_url, case when p.source_url is not null then v_images end, v_barcode,
          -- Never asked means no: their photo is offered to admins only with a yes.
          case when v_photo is null then false else coalesce(p_share_photo, false) end,
          'approved', now(), v_product, v_variant, true, v_new, v_new and coalesce(p_short_name, false));

  update public.personal_products set linked_variant_id = v_variant where id = p.id;
  return v_product;
end $$;
revoke all on function public.add_to_catalogue(uuid, jsonb, boolean, text[], text, boolean) from public, anon;
grant execute on function public.add_to_catalogue(uuid, jsonb, boolean, text[], text, boolean) to authenticated;

drop function if exists public.admin_recently_added(int, int);
create or replace function public.admin_recently_added(p_limit int default 50, p_offset int default 0)
returns table (
  submission_id uuid, product_id uuid, brand_name text, name text, category public.product_category,
  variant_label text, image_url text, catalog_status public.catalog_status, new_product boolean,
  created_at timestamptz, added_by text, has_their_photo boolean, open_reports int,
  duplicate_id uuid, duplicate_name text, short_name boolean
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select s.id, pr.id, b.name, pr.name, pr.category, s.variant_label, pr.image_url, pr.catalog_status,
           s.new_product, s.created_at, u.email::text,
           s.image_path is not null and s.photo_shared is distinct from false,
           (select count(*)::int from public.product_reports r where r.product_id = pr.id and r.resolved_at is null),
           d.id, d.name,
           -- Still the short name it was added with (an admin's rename clears the flag).
           s.short_name and lower(pr.name) = lower(s.name)
      from public.catalog_submissions s
      join public.products pr on pr.id = s.product_id
      join public.brands b on b.id = pr.brand_id
      left join auth.users u on u.id = s.user_id
      left join lateral (
        select o.id, o.name from public.products o
         where o.brand_id = pr.brand_id and o.id <> pr.id and o.catalog_status = 'active'
           and o.created_at <= pr.created_at
           and extensions.similarity(lower(o.name), lower(pr.name)) >= 0.45
         order by extensions.similarity(lower(o.name), lower(pr.name)) desc limit 1
      ) d on s.new_product
     where s.added_directly
     order by s.created_at desc
     limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end $$;
revoke all on function public.admin_recently_added(int, int) from public, anon;
grant execute on function public.admin_recently_added(int, int) to authenticated;
