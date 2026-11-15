-- Beauty Shelf — products from a link wait for a catalogue photo (DECISIONS.md D38).
--
-- 1. A suggestion keeps the shop link, the addresses of the photos found on that page (for
--    the admin to look at, never stored as images) and the barcode.
-- 2. Approving can set the catalogue image the admin chose (an upload, or a page photo the
--    brand allows), passed straight to admin_save_product.
-- 3. Approving or linking records a 'catalogued' event on the person's library entry, so the
--    app can say "now in the catalogue" and the Diary shows it.

alter table public.catalog_submissions
  add column if not exists source_url text
    check (source_url is null or (char_length(source_url) <= 2000 and source_url ~* '^https?://')),
  add column if not exists page_image_urls text[]
    check (page_image_urls is null or cardinality(page_image_urls) <= 6),
  add column if not exists barcode text
    check (barcode is null or barcode ~ '^[0-9]{8,14}$');

grant select (source_url, barcode) on public.catalog_submissions to authenticated;

alter type public.product_event_type add value if not exists 'catalogued';

-- Sending: as before, plus the link (from the product), the page's photo addresses and barcode.
drop function if exists public.submit_personal_product(uuid, text);
create or replace function public.submit_personal_product(
  p_personal_product_id uuid,
  p_note text default null,
  p_page_image_urls text[] default null,
  p_barcode text default null
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  p public.personal_products;
  v_id uuid;
  v_images text[];
begin
  select * into p from public.personal_products
   where id = p_personal_product_id and user_id = auth.uid();
  if p.id is null then
    raise exception 'product not found' using errcode = 'P0002';
  end if;
  if p.linked_variant_id is not null then
    raise exception 'already_in_catalogue' using errcode = 'P0001', hint = 'This product is already in the catalogue.';
  end if;
  if (select count(*) from public.catalog_submissions s
       where s.user_id = auth.uid() and s.status = 'pending') >= 20 then
    raise exception 'too_many_pending' using errcode = 'P0001',
      hint = 'You have 20 products waiting for review. Try again once some are reviewed.';
  end if;

  -- Only web addresses, at most six, and only when the product came from a link.
  select array_agg(u) into v_images
    from (select u from unnest(coalesce(p_page_image_urls, '{}')) u
           where u ~* '^https?://' and char_length(u) <= 2000 limit 6) x;
  if p.source_url is null then
    v_images := null;
  end if;

  insert into public.catalog_submissions
    (user_id, personal_product_id, brand_name, name, category, variant_label, image_path, note,
     source_url, page_image_urls, barcode)
  values (p.user_id, p.id, p.brand_name, p.name, p.category, p.variant_label,
          case when p.image_from_shop then null else p.image_path end, nullif(btrim(p_note), ''),
          p.source_url, v_images,
          case when p_barcode ~ '^[0-9]{8,14}$' then p_barcode end)
  on conflict (personal_product_id) where status = 'pending' do nothing
  returning id into v_id;

  if v_id is null then
    select s.id into v_id from public.catalog_submissions s
     where s.personal_product_id = p.id and s.status = 'pending';
  end if;
  return v_id;
end $$;
revoke all on function public.submit_personal_product(uuid, text, text[], text) from public, anon;
grant execute on function public.submit_personal_product(uuid, text, text[], text) to authenticated;

-- The person's library entry learns it is now in the catalogue.
create or replace function public.record_catalogued(p_personal_product_id uuid)
returns void
language sql security definer set search_path = public as $$
  insert into public.product_events (library_item_id, user_id, event_type, to_status)
  select li.id, li.user_id, 'catalogued', li.ownership_status
    from public.library_items li where li.personal_product_id = p_personal_product_id;
$$;
revoke all on function public.record_catalogued(uuid) from public, anon, authenticated;

drop function if exists public.admin_approve_submission(uuid, text, text, public.product_category, text, text, text);
create or replace function public.admin_approve_submission(
  p_id uuid,
  p_brand_name text,
  p_name text,
  p_category public.product_category,
  p_description text default null,
  p_variant_label text default null,
  p_variant_kind text default 'shade',
  p_image_url text default null
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.catalog_submissions;
  v_product uuid;
  v_variant uuid;
  v_label text := nullif(btrim(p_variant_label), '');
begin
  perform public.assert_admin();
  s := public.lock_pending_submission(p_id);

  v_product := public.admin_save_product(null, p_brand_name, p_name, p_category, p_description,
                                         nullif(btrim(p_image_url), ''), v_label is null);
  if v_label is not null then
    insert into public.product_variants (product_id, label, shade_name, size_label, sort_order, barcode)
    values (v_product, v_label,
            case when p_variant_kind = 'shade' then v_label end,
            case when p_variant_kind = 'size' then v_label end, 1, s.barcode)
    returning id into v_variant;
  else
    select v.id into v_variant from public.product_variants v where v.product_id = v_product and v.is_default;
    if s.barcode is not null then
      update public.product_variants set barcode = s.barcode where id = v_variant
        and not exists (select 1 from public.product_variants x where x.barcode = s.barcode);
    end if;
  end if;

  update public.personal_products set linked_variant_id = v_variant where id = s.personal_product_id;
  update public.catalog_submissions
     set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), product_id = v_product, variant_id = v_variant
   where id = s.id;
  perform public.record_catalogued(s.personal_product_id);
  perform public.record_admin_action('submission.approved', 'product', v_product, 'Approved ' || btrim(p_name));
  return v_product;
end $$;

create or replace function public.admin_link_submission(p_id uuid, p_variant_id uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.catalog_submissions;
  v_product uuid;
  v_name text;
begin
  perform public.assert_admin();
  s := public.lock_pending_submission(p_id);
  select v.product_id, p.name into v_product, v_name
    from public.product_variants v join public.products p on p.id = v.product_id
   where v.id = p_variant_id;
  if v_product is null then
    raise exception 'variant_not_found' using errcode = 'P0001', hint = 'That shade or size no longer exists.';
  end if;

  update public.personal_products set linked_variant_id = p_variant_id where id = s.personal_product_id;
  update public.catalog_submissions
     set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), product_id = v_product, variant_id = p_variant_id
   where id = s.id;
  perform public.record_catalogued(s.personal_product_id);
  perform public.record_admin_action('submission.linked', 'product', v_product, 'Linked ' || s.name || ' to ' || v_name);
  return v_product;
end $$;

revoke all on function public.admin_approve_submission(uuid, text, text, public.product_category, text, text, text, text) from public, anon;
grant execute on function public.admin_approve_submission(uuid, text, text, public.product_category, text, text, text, text) to authenticated;
revoke all on function public.admin_link_submission(uuid, uuid) from public, anon;
grant execute on function public.admin_link_submission(uuid, uuid) to authenticated;
