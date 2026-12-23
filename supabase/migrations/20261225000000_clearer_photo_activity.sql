-- D108 · Activity names the product whose photo was made smaller, with the sizes, and records
-- "Delete unused photos". The first lines named files ("product-74d1b9d6.png → …webp"), and
-- deleting 66 unused files left no record at all.

drop function if exists public.admin_replace_catalog_photo(text, text);

-- "NAIRIAN Moisturizer nourishing & hydrating", or "… and 2 more" when several use the file.
create or replace function public.catalog_photo_owner(p_path text)
returns table (product_id uuid, label text)
language sql stable security definer set search_path = public as $$
  with users_of as (
    select p.id, p.created_at from public.products p where p.image_url = p_path
    union
    select v.product_id, p.created_at from public.product_variants v
      join public.products p on p.id = v.product_id where v.image_url = p_path
  ), first as (
    select u.id from users_of u order by u.created_at limit 1
  )
  select f.id,
         btrim(coalesce(b.name, '') || ' ' || p.name)
           || case when (select count(distinct id) from users_of) > 1
                   then ' and ' || ((select count(distinct id) from users_of) - 1) || ' more' else '' end
    from first f join public.products p on p.id = f.id left join public.brands b on b.id = p.brand_id;
$$;
revoke all on function public.catalog_photo_owner(text) from public, anon, authenticated;

create or replace function public.admin_replace_catalog_photo(
  p_old text, p_new text, p_old_bytes bigint default null, p_new_bytes bigint default null
)
returns int
language plpgsql security definer set search_path = public, storage as $$
declare
  v_products int;
  v_variants int;
  v_owner record;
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
    select * into v_owner from public.catalog_photo_owner(p_new);
    perform public.record_admin_action('photo.smaller', 'product', v_owner.product_id,
      'Made the photo of ' || coalesce(v_owner.label, 'a product') || ' smaller'
        || case when p_old_bytes > 0 and p_new_bytes > 0
                then ' (' || pg_size_pretty(p_old_bytes) || ' → ' || pg_size_pretty(p_new_bytes) || ')' else '' end);
  end if;
  return v_products + v_variants;
end $$;
revoke all on function public.admin_replace_catalog_photo(text, text, bigint, bigint) from public, anon;
grant execute on function public.admin_replace_catalog_photo(text, text, bigint, bigint) to authenticated;

-- One line per "Delete unused photos" (the console deletes through the Storage API, then says so here).
create or replace function public.admin_log_unused_photos_deleted(p_count int, p_bytes bigint)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_admin();
  if coalesce(p_count, 0) <= 0 then return; end if;
  perform public.record_admin_action('photo.deleted_unused', 'photo', null,
    'Deleted ' || p_count || ' unused catalogue ' || case when p_count = 1 then 'photo' else 'photos' end
      || ' (' || pg_size_pretty(greatest(coalesce(p_bytes, 0), 0)) || ')');
end $$;
revoke all on function public.admin_log_unused_photos_deleted(int, bigint) from public, anon;
grant execute on function public.admin_log_unused_photos_deleted(int, bigint) to authenticated;

-- The lines already written: name the product instead of the files.
with renamed as (
  select a.id, o.product_id, o.label
    from public.admin_activity a,
         lateral public.catalog_photo_owner('catalog-images/' || substring(a.summary from '→ (\S+)$')) o
   where a.action = 'photo.smaller' and a.summary like 'Made a photo smaller: %'
)
update public.admin_activity a
   set summary = 'Made the photo of ' || r.label || ' smaller', target_type = 'product', target_id = r.product_id
  from renamed r
 where a.id = r.id;

-- The Products list says whether each product is public or only its owner's (D108).
create or replace function public.admin_list_products(p_query text default null, p_category product_category default null,
  p_status catalog_status default null, p_limit integer default 50, p_offset integer default 0)
returns jsonb
language plpgsql stable security definer set search_path to 'public', 'extensions' as $$
declare
  v_pats text[] := public.search_patterns(p_query);
begin
  perform public.assert_admin();
  return (
    with hits as (
      select p.*, b.name as brand_name
      from public.products p
      join public.brands b on b.id = p.brand_id
      where (p_category is null or p.category = p_category)
        and (p_status is null or p.catalog_status = p_status)
        and (v_pats is null or p.search_text ilike all (v_pats))
    )
    select jsonb_build_object(
      'total', (select count(*) from hits),
      'rows', coalesce((
        select jsonb_agg(to_jsonb(r)) from (
          select h.id, h.name, h.brand_name, h.category, h.image_url, h.catalog_status, h.is_public,
                 (select count(*) from public.product_variants v where v.product_id = h.id) as variant_count
          from hits h
          order by h.brand_name, h.name
          limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
        ) r
      ), '[]'::jsonb)
    )
  );
end $$;
