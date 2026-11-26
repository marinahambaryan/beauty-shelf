-- Beauty Shelf — a person can let their own photo become the catalogue photo (D70).
--
-- Sending a product for review already shows the reviewer their photo. Now they can also agree
-- that, if the product is added, their photo (cut out, on a transparent background) is the one
-- everyone sees. catalog_submissions.photo_shared records that yes; the admin console only
-- offers "Their photo" when it is true. It is only ever true when there is a photo of their own:
-- a shop photo saved from a link is not theirs to give.

alter table public.catalog_submissions
  add column if not exists photo_shared boolean not null default false;

grant select (photo_shared) on public.catalog_submissions to authenticated;

drop function if exists public.submit_personal_product(uuid, text, text[], text);
create or replace function public.submit_personal_product(
  p_personal_product_id uuid,
  p_note text default null,
  p_page_image_urls text[] default null,
  p_barcode text default null,
  p_share_photo boolean default false
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  p public.personal_products;
  v_id uuid;
  v_images text[];
  v_photo text;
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

  v_photo := case when p.image_from_shop then null else p.image_path end;

  insert into public.catalog_submissions
    (user_id, personal_product_id, brand_name, name, category, variant_label, image_path, note,
     source_url, page_image_urls, barcode, photo_shared)
  values (p.user_id, p.id, p.brand_name, p.name, p.category, p.variant_label,
          v_photo, nullif(btrim(p_note), ''),
          p.source_url, v_images,
          case when p_barcode ~ '^[0-9]{8,14}$' then p_barcode end,
          coalesce(p_share_photo, false) and v_photo is not null)
  on conflict (personal_product_id) where status = 'pending' do nothing
  returning id into v_id;

  if v_id is null then
    select s.id into v_id from public.catalog_submissions s
     where s.personal_product_id = p.id and s.status = 'pending';
    -- Sending again while it waits can still add a yes for the photo, never take one away.
    if coalesce(p_share_photo, false) and v_photo is not null then
      update public.catalog_submissions set photo_shared = true where id = v_id;
    end if;
  end if;
  return v_id;
end $$;
revoke all on function public.submit_personal_product(uuid, text, text[], text, boolean) from public, anon;
grant execute on function public.submit_personal_product(uuid, text, text[], text, boolean) to authenticated;
