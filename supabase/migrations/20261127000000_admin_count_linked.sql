-- Beauty Shelf — "In N libraries" on the admin product page counts everyone who has it.
--
-- Approving or linking a submission links the sender's own product to the catalogue
-- (personal_products.linked_variant_id); their library entry stays theirs. The count only
-- looked at entries added from the catalogue, so a just-approved product said "In 0 libraries".
-- Same function as 20261121000000_shop_links, with the count widened.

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
        'barcode', pv.barcode, 'is_default', pv.is_default,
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

revoke all on function public.admin_get_product(uuid) from public, anon, authenticated;
grant execute on function public.admin_get_product(uuid) to authenticated;
