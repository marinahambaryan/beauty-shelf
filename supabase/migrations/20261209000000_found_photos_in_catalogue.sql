-- Beauty Shelf — a photo found online goes into the catalogue with the product (D87).
--
-- Until now a photo found online or on a shop's page stayed only the person's own Polaroid
-- (D66, D85), and adding a product never sent it, so the catalogue product had no photo and the
-- admin console couldn't see one. Now every add records its photo: catalog_submissions.photo_from_shop
-- marks one that came from a shop or a search, which is the catalogue's to use without asking;
-- a photo they took themselves is still used only if they said yes (photo_shared). The
-- catalogue-photo Edge Function then copies it into the catalogue right after the add, cut out
-- when it can be, so everyone who finds the product sees it. Admins can read these photos
-- (storage policy) and replace them from the product's page.

alter table public.catalog_submissions
  add column if not exists photo_from_shop boolean not null default false;
grant select (photo_from_shop) on public.catalog_submissions to authenticated;

-- Products added before this: attach the photo they were added with.
update public.catalog_submissions s
   set image_path = p.image_path,
       photo_from_shop = true
  from public.personal_products p
 where p.id = s.personal_product_id
   and s.image_path is null
   and p.image_path is not null
   and p.image_from_shop;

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
  -- Every photo goes with it now (D87): a photo found online or on a shop's page is the
  -- catalogue's to use; their own camera photo only if they said yes.
  v_photo := p.image_path;

  insert into public.catalog_submissions
    (user_id, personal_product_id, brand_name, name, category, variant_label, image_path,
     source_url, page_image_urls, barcode, photo_shared, photo_from_shop, status, reviewed_at, product_id, variant_id,
     added_directly, new_product, short_name)
  values (p.user_id, p.id, v_brand_name, p.name, p.category, p.variant_label, v_photo,
          p.source_url, case when p.source_url is not null then v_images end, v_barcode,
          -- Never asked means no: their photo is offered to admins only with a yes.
          case when v_photo is null then false else coalesce(p_share_photo, false) end,
          coalesce(p.image_from_shop, false) and v_photo is not null,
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
           s.image_path is not null and (s.photo_from_shop or s.photo_shared is distinct from false),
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

-- Admins may read a photo someone sent while it waits for review, and afterwards when it went
-- into the catalogue and it's from a shop or they didn't say no to sharing it.
create or replace function public.submission_photo_for_admin(p_name text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.catalog_submissions s
     where s.image_path = p_name
       and (s.status = 'pending'
            or (s.status = 'approved' and s.product_id is not null
                and (s.photo_from_shop or s.photo_shared is distinct from false)))
  );
$$;

drop function if exists public.admin_list_product_photos(uuid);
create or replace function public.admin_list_product_photos(p_product_id uuid)
returns table (submission_id uuid, image_path text, submitted_by text, photo_shared boolean,
               photo_from_shop boolean, reviewed_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select s.id, s.image_path, u.email::text, s.photo_shared, s.photo_from_shop, s.reviewed_at
      from public.catalog_submissions s
      join auth.users u on u.id = s.user_id
     where s.product_id = p_product_id
       and s.status = 'approved'
       and s.image_path is not null
       and (s.photo_from_shop or s.photo_shared is distinct from false)
     order by s.reviewed_at desc nulls last
     limit 12;
end $$;
revoke all on function public.admin_list_product_photos(uuid) from public, anon;
grant execute on function public.admin_list_product_photos(uuid) to authenticated;

-- Catalogue products without a photo that someone's add brought a usable one for: the admin
-- console fills them in one go (Products, "Add the photos they were added with").
create or replace function public.admin_products_missing_photo()
returns table (product_id uuid, name text, submission_id uuid, image_path text, photo_from_shop boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select distinct on (pr.id) pr.id, pr.name, s.id, s.image_path, s.photo_from_shop
      from public.products pr
      join public.catalog_submissions s on s.product_id = pr.id
     where pr.image_url is null
       and s.status = 'approved'
       and s.image_path is not null
       and (s.photo_from_shop or s.photo_shared is distinct from false)
     order by pr.id, s.photo_from_shop desc, s.reviewed_at desc nulls last;
end $$;
revoke all on function public.admin_products_missing_photo() from public, anon;
grant execute on function public.admin_products_missing_photo() to authenticated;
