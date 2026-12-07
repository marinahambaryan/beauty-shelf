-- Beauty Shelf — a photo per shade (D91).
--
-- A product with shades (milky GLAZED 02 and 04) had one catalogue photo for all of them, so an
-- admin could only accept one of the photos people added. Shades already had their own
-- image_url (the app shows it before the product's), but nothing set it. Admins can now set
-- or remove a shade's photo, and see which shade each photo people sent was added with.

create or replace function public.admin_set_variant_image(p_variant_id uuid, p_image_url text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_product uuid;
begin
  perform public.assert_admin();
  if p_image_url is not null and p_image_url !~ '^catalog-images/[A-Za-z0-9._-]+$' then
    raise exception 'bad_image' using errcode = '22023';
  end if;
  update public.product_variants v
     set image_url = p_image_url
   where v.id = p_variant_id
  returning v.product_id, coalesce(v.label, 'its only entry') into v_product, v_name;
  if v_product is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public.record_admin_action('product.updated', 'product', v_product,
    case when p_image_url is null then 'Removed the photo of ' else 'Changed the photo of ' end
    || (select name from public.products where id = v_product) || ' ' || v_name);
end $$;
revoke all on function public.admin_set_variant_image(uuid, text) from public, anon;
grant execute on function public.admin_set_variant_image(uuid, text) to authenticated;

-- Each shade's own photo on the admin product page.
create or replace function public.admin_get_product(p_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  perform public.assert_admin();
  select to_jsonb(p) - 'search_text' || jsonb_build_object(
    'brand_name', b.name,
    'variants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pv.id, 'label', pv.label, 'shade_name', pv.shade_name, 'size_label', pv.size_label,
        'barcode', pv.barcode, 'is_default', pv.is_default, 'image_url', pv.image_url,
        'in_libraries', (
          select count(*) from public.library_items li
          left join public.personal_products pp on pp.id = li.personal_product_id
          where li.catalog_variant_id = pv.id or pp.linked_variant_id = pv.id
        )
      ) order by pv.sort_order, pv.label)
      from public.product_variants pv where pv.product_id = p.id
    ), '[]'::jsonb),
    'links', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'url', l.url, 'shop', l.shop) order by l.sort_order, l.created_at)
      from public.product_links l where l.product_id = p.id
    ), '[]'::jsonb)
  ) into v
  from public.products p join public.brands b on b.id = p.brand_id
  where p.id = p_id;
  return v;
end $$;

-- Which shade each photo people sent was added with.
drop function if exists public.admin_list_product_photos(uuid);
create function public.admin_list_product_photos(p_product_id uuid)
returns table (submission_id uuid, image_path text, submitted_by text, photo_shared boolean,
               photo_from_shop boolean, reviewed_at timestamptz, variant_id uuid, variant_label text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select s.id, s.image_path, u.email::text, s.photo_shared, s.photo_from_shop, s.reviewed_at,
           s.variant_id, coalesce(v.label, s.variant_label)
      from public.catalog_submissions s
      join auth.users u on u.id = s.user_id
      left join public.product_variants v on v.id = s.variant_id
     where s.product_id = p_product_id
       and s.status = 'approved'
       and s.image_path is not null
       and (s.photo_from_shop or s.photo_shared is distinct from false)
     order by s.reviewed_at desc nulls last
     limit 12;
end $$;
revoke all on function public.admin_list_product_photos(uuid) from public, anon;
grant execute on function public.admin_list_product_photos(uuid) to authenticated;
