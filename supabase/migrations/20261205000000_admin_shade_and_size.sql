-- Beauty Shelf — the admin console keeps shade and size apart too (DECISIONS.md D76).
-- Saving a variant and approving a submission take a shade and a size; the variant's label is
-- the two read together ("120 · 30 ml"). The old single label with a kind still works.

drop function if exists public.admin_save_variant(uuid, uuid, text, text, text);
create or replace function public.admin_save_variant(
  p_id uuid, p_product_id uuid, p_label text default null, p_kind text default 'shade', p_barcode text default null,
  p_shade_name text default null, p_size_label text default null
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := p_id;
  v_shade text := nullif(btrim(p_shade_name), '');
  v_size text := nullif(btrim(p_size_label), '');
  v_label text;
  v_barcode text := nullif(btrim(p_barcode), '');
  v_default boolean;
begin
  perform public.assert_admin();
  -- Shade and size are two fields (D76); the old single label with a kind still works.
  if v_shade is null and v_size is null then
    v_label := nullif(btrim(p_label), '');
    v_shade := case when p_kind = 'shade' then v_label end;
    v_size := case when p_kind = 'size' then v_label end;
  else
    v_label := concat_ws(' · ', v_shade, v_size);
  end if;
  if v_barcode is not null and v_barcode !~ '^[0-9]{8,14}$' then
    raise exception 'invalid_barcode' using errcode = 'P0001', hint = 'A barcode is 8 to 14 digits.';
  end if;

  if v_id is null then
    if v_label is null then
      raise exception 'label_required' using errcode = 'P0001', hint = 'Add a shade or size name.';
    end if;
    -- A product can't offer an unnamed choice next to named ones (D2).
    if exists (select 1 from public.product_variants v
                where v.product_id = p_product_id and v.is_default and v.label is null) then
      raise exception 'unnamed_default' using errcode = 'P0001',
        hint = 'Name the existing entry first, so people can tell it apart.';
    end if;
  else
    select v.is_default into v_default from public.product_variants v where v.id = v_id;
    if v_label is null and (not coalesce(v_default, false)
        or (select count(*) from public.product_variants v where v.product_id = p_product_id) > 1) then
      raise exception 'label_required' using errcode = 'P0001', hint = 'Add a shade or size name.';
    end if;
  end if;

  begin
    if v_id is null then
      insert into public.product_variants (product_id, label, shade_name, size_label, barcode, sort_order)
      values (p_product_id, v_label, v_shade, v_size,
              v_barcode,
              coalesce((select max(v.sort_order) + 1 from public.product_variants v where v.product_id = p_product_id), 1))
      returning id into v_id;
    else
      update public.product_variants
         set label = v_label,
             shade_name = v_shade,
             size_label = v_size,
             barcode = v_barcode
       where id = v_id and product_id = p_product_id;
    end if;
  exception when unique_violation then
    raise exception 'variant_exists' using errcode = 'P0001',
      hint = 'That name or barcode is already in use.';
  end;
  perform public.record_admin_action('variant.saved', 'product', p_product_id,
    'Saved ' || coalesce(v_label, 'the default entry') || ' on ' || (select p.name from public.products p where p.id = p_product_id));
  return v_id;
end $$;
revoke all on function public.admin_save_variant(uuid, uuid, text, text, text, text, text) from public, anon;
grant execute on function public.admin_save_variant(uuid, uuid, text, text, text, text, text) to authenticated;

drop function if exists public.admin_approve_submission(uuid, text, text, public.product_category, text, text, text, text);
create or replace function public.admin_approve_submission(
  p_id uuid,
  p_brand_name text,
  p_name text,
  p_category public.product_category,
  p_description text default null,
  p_variant_label text default null,
  p_variant_kind text default 'shade',
  p_image_url text default null,
  p_shade_name text default null,
  p_size_label text default null
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.catalog_submissions;
  v_product uuid;
  v_variant uuid;
  v_shade text := nullif(btrim(p_shade_name), '');
  v_size text := nullif(btrim(p_size_label), '');
  v_label text;
begin
  perform public.assert_admin();
  -- Shade and size are two fields (D76); the old single label with a kind still works.
  if v_shade is null and v_size is null then
    v_label := nullif(btrim(p_variant_label), '');
    v_shade := case when p_variant_kind = 'shade' then v_label end;
    v_size := case when p_variant_kind = 'size' then v_label end;
  else
    v_label := concat_ws(' · ', v_shade, v_size);
  end if;
  s := public.lock_pending_submission(p_id);

  v_product := public.admin_save_product(null, p_brand_name, p_name, p_category, p_description,
                                         nullif(btrim(p_image_url), ''), v_label is null);
  if v_label is not null then
    insert into public.product_variants (product_id, label, shade_name, size_label, sort_order, barcode)
    values (v_product, v_label, v_shade, v_size, 1, s.barcode)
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
revoke all on function public.admin_approve_submission(uuid, text, text, public.product_category, text, text, text, text, text, text) from public, anon;
grant execute on function public.admin_approve_submission(uuid, text, text, public.product_category, text, text, text, text, text, text) to authenticated;
