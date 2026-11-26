-- Beauty Shelf — reviewers can use the photo someone sent unless they said no (D70).
--
-- photo_shared now has three answers: true (they said yes), false (they said no) and null (they
-- were never asked: sent before the app had the question, or from an older version of the app).
-- The admin console offers their photo for true and null, and never for false. A photo is also
-- readable by admins after review, for products that went into the catalogue with that answer,
-- so a catalogue product without a photo can still get one from the people who have it.

alter table public.catalog_submissions alter column photo_shared drop not null;
alter table public.catalog_submissions alter column photo_shared set default null;
-- Everything recorded as false so far was "never asked": the question shipped with this change.
update public.catalog_submissions set photo_shared = null where photo_shared = false and image_path is not null;

create or replace function public.submit_personal_product(
  p_personal_product_id uuid,
  p_note text default null,
  p_page_image_urls text[] default null,
  p_barcode text default null,
  p_share_photo boolean default null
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
          -- No photo of their own: nothing to share. Otherwise their answer, or null if not asked.
          case when v_photo is null then false else p_share_photo end)
  on conflict (personal_product_id) where status = 'pending' do nothing
  returning id into v_id;

  if v_id is null then
    select s.id into v_id from public.catalog_submissions s
     where s.personal_product_id = p.id and s.status = 'pending';
    -- Sending again while it waits can still add a yes for the photo, never take one away.
    if p_share_photo and v_photo is not null then
      update public.catalog_submissions set photo_shared = true where id = v_id;
    end if;
  end if;
  return v_id;
end $$;
revoke all on function public.submit_personal_product(uuid, text, text[], text, boolean) from public, anon;
grant execute on function public.submit_personal_product(uuid, text, text[], text, boolean) to authenticated;

-- Admins may read a photo someone sent while it waits for review, and afterwards when it went
-- into the catalogue (added or linked) and they didn't say no to sharing it.
create or replace function public.submission_photo_for_admin(p_name text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.catalog_submissions s
     where s.image_path = p_name
       and (s.status = 'pending'
            or (s.status = 'approved' and s.product_id is not null and s.photo_shared is distinct from false))
  );
$$;
revoke all on function public.submission_photo_for_admin(text) from public, anon;
-- Called inside a storage policy, which runs as the signed-in user.
grant execute on function public.submission_photo_for_admin(text) to authenticated;

drop policy if exists "photos: admins read submitted" on storage.objects;
create policy "photos: admins read submitted" on storage.objects for select to authenticated
  using (bucket_id = 'product-photos' and public.is_admin() and public.submission_photo_for_admin(name));

-- Photos people sent of a catalogue product, newest first, for a product page that has none yet.
create or replace function public.admin_list_product_photos(p_product_id uuid)
returns table (submission_id uuid, image_path text, submitted_by text, photo_shared boolean, reviewed_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select s.id, s.image_path, u.email::text, s.photo_shared, s.reviewed_at
      from public.catalog_submissions s
      join auth.users u on u.id = s.user_id
     where s.product_id = p_product_id
       and s.status = 'approved'
       and s.image_path is not null
       and s.photo_shared is distinct from false
     order by s.reviewed_at desc nulls last
     limit 12;
end $$;
revoke all on function public.admin_list_product_photos(uuid) from public, anon;
grant execute on function public.admin_list_product_photos(uuid) to authenticated;
