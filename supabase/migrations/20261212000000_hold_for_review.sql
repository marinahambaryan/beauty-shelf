-- Beauty Shelf — products found on the web that need a look wait in To publish (D93).
--
-- "Add from the web" checks every product it finds (the photo cut out and measured, the name
-- and category, optionally a model's look at the photo). The ones that pass are added public;
-- the questionable ones are added private, with why, and wait in To publish → To decide.

alter table public.products add column if not exists review_note text;

create or replace function public.admin_hold_for_review(p_id uuid, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_admin();
  update public.products
     set is_public = false, published_at = null, kept_private_at = null, kept_private_note = null,
         kept_private_owners = null, kept_private_name = null, kept_private_had_photo = null,
         review_note = nullif(btrim(left(p_note, 500)), '')
   where id = p_id;
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
end $$;
revoke all on function public.admin_hold_for_review(uuid, text) from public, anon;
grant execute on function public.admin_hold_for_review(uuid, text) to authenticated;

-- Publishing or keeping private settles what needed a look.
create or replace function public.products_clear_review_note()
returns trigger
language plpgsql set search_path = public as $$
begin
  if new.is_public or new.kept_private_at is not null then new.review_note := null; end if;
  return new;
end $$;
drop trigger if exists products_clear_review_note on public.products;
create trigger products_clear_review_note before update of is_public, kept_private_at on public.products
  for each row execute function public.products_clear_review_note();

drop function if exists public.admin_private_products(boolean);
create function public.admin_private_products(p_kept boolean default false)
returns table (
  product_id uuid, name text, brand_name text, category public.product_category, image_url text,
  image_needs_review boolean, created_at timestamptz, owners int, added_by text, variants text,
  shops text, short_name boolean, has_sent_photo boolean, duplicate_id uuid, duplicate_name text,
  duplicate_image text, kept_private_at timestamptz, kept_private_note text,
  more_owners int, name_changed boolean, photo_added boolean, review_note text
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select pr.id, pr.name, b.name, pr.category, pr.image_url, pr.image_needs_review, pr.created_at,
           o.n, s.email,
           (select string_agg(v.label, ', ' order by v.sort_order) from public.product_variants v
             where v.product_id = pr.id and v.label is not null),
           (select string_agg(l.shop, ', ' order by l.sort_order) from public.product_links l where l.product_id = pr.id),
           coalesce(s.short_name, false),
           s.has_photo,
           d.id, d.name, d.image_url,
           pr.kept_private_at, pr.kept_private_note,
           greatest(o.n - coalesce(pr.kept_private_owners, o.n), 0),
           pr.kept_private_name is not null and pr.kept_private_name is distinct from pr.name,
           coalesce(not pr.kept_private_had_photo and pr.image_url is not null, false),
           pr.review_note
      from public.products pr
      join public.brands b on b.id = pr.brand_id
      cross join lateral (select count(*)::int as n from public.product_owner_ids(pr.id)) o
      left join lateral (
        select u.email::text as email, cs.short_name,
               cs.image_path is not null and (cs.photo_from_shop or cs.photo_shared is distinct from false) as has_photo
          from public.catalog_submissions cs left join auth.users u on u.id = cs.user_id
         where cs.product_id = pr.id order by cs.created_at limit 1
      ) s on true
      left join lateral (
        select x.id, x.name, x.image_url from public.products x
         where x.brand_id = pr.brand_id and x.id <> pr.id and x.is_public and x.catalog_status = 'active'
           and extensions.similarity(lower(x.name), lower(pr.name)) >= 0.45
         order by extensions.similarity(lower(x.name), lower(pr.name)) desc limit 1
      ) d on true
     where not pr.is_public
       and pr.catalog_status = 'active'
       and (pr.kept_private_at is not null) = coalesce(p_kept, false)
     order by pr.created_at desc
     limit 200;
end $$;
revoke all on function public.admin_private_products(boolean) from public, anon;
grant execute on function public.admin_private_products(boolean) to authenticated;
