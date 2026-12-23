-- D107 · Catalogue photos: what each file is used by, and swapping a file for a smaller one.
-- Replacing a product's photo never deleted the old file, so 60 unused files (27 MB, mostly
-- Open Beauty Facts originals) had piled up; and the cut-outs made when someone adds a product
-- (catalogue-photo) are PNGs ten times the size of the admin's WebPs. The admin console now
-- deletes a replaced file when nothing uses it any more, can delete the unused ones, and can
-- make big photos smaller. Files are deleted through the Storage API by the console (admins
-- may delete in catalog-images); these two functions only read and repoint.

create or replace function public.admin_catalog_photos(p_names text[] default null)
returns table (name text, bytes bigint, mimetype text, created_at timestamptz, products int, variants int)
language plpgsql stable security definer set search_path = public, storage as $$
begin
  perform public.assert_admin();
  return query
    select o.name::text, coalesce((o.metadata ->> 'size')::bigint, 0), o.metadata ->> 'mimetype', o.created_at,
           (select count(*)::int from public.products p where p.image_url = 'catalog-images/' || o.name),
           (select count(*)::int from public.product_variants v where v.image_url = 'catalog-images/' || o.name)
      from storage.objects o
     where o.bucket_id = 'catalog-images'
       and (p_names is null or o.name = any (p_names))
     order by o.created_at;
end $$;
revoke all on function public.admin_catalog_photos(text[]) from public, anon;
grant execute on function public.admin_catalog_photos(text[]) to authenticated;

-- Points every product and shade that shows one file at another (a smaller copy of it), and
-- nothing else: credit and "needs a look" stay as they were.
create or replace function public.admin_replace_catalog_photo(p_old text, p_new text)
returns int
language plpgsql security definer set search_path = public, storage as $$
declare
  v_products int;
  v_variants int;
begin
  perform public.assert_admin();
  if p_old !~ '^catalog-images/[A-Za-z0-9._-]+$' or p_new !~ '^catalog-images/[A-Za-z0-9._-]+$' or p_old = p_new then
    raise exception 'bad_image' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'catalog-images' and 'catalog-images/' || o.name = p_new) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.products set image_url = p_new where image_url = p_old;
  get diagnostics v_products = row_count;
  update public.product_variants set image_url = p_new where image_url = p_old;
  get diagnostics v_variants = row_count;
  if v_products + v_variants > 0 then
    perform public.record_admin_action('photo.smaller', 'photo', null,
      'Made a photo smaller: ' || substr(p_old, 16) || ' → ' || substr(p_new, 16));
  end if;
  return v_products + v_variants;
end $$;
revoke all on function public.admin_replace_catalog_photo(text, text) from public, anon;
grant execute on function public.admin_replace_catalog_photo(text, text) to authenticated;
