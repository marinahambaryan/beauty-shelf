-- Beauty Shelf — products people add are private until an admin publishes them (D88).
--
-- Changes D81. Adding a product still puts it straight into the catalogue, so it works fully for
-- whoever added it, and anyone else who adds the same product joins it (no duplicates). But a
-- new product starts private: only the people who have it can see it, so it isn't found in
-- search or top rated. An admin publishes it from To publish (or keeps it private, or merges it
-- into a public product). Publishing tells the people who have it, with a 'catalogued' event.
-- A product kept private comes back to the admin's attention only as a hint: more people added
-- it, its name changed, or it got a photo since. Products that existed before stay public.

alter table public.products
  add column if not exists is_public boolean not null default true,
  add column if not exists published_at timestamptz,
  add column if not exists kept_private_at timestamptz,
  add column if not exists kept_private_note text,
  add column if not exists kept_private_owners int,
  add column if not exists kept_private_name text,
  add column if not exists kept_private_had_photo boolean;
create index if not exists products_private on public.products (created_at desc) where not is_public;

-- Who has a product: their library entry is the product's shade or size, or their own product
-- is linked to one.
create or replace function public.product_owner_ids(p_product_id uuid)
returns setof uuid
language sql stable security definer set search_path = public as $$
  select li.user_id from public.library_items li
    join public.product_variants v on v.id = li.catalog_variant_id
   where v.product_id = p_product_id
  union
  select pp.user_id from public.personal_products pp
    join public.product_variants v on v.id = pp.linked_variant_id
   where v.product_id = p_product_id;
$$;
revoke all on function public.product_owner_ids(uuid) from public, anon, authenticated;

create or replace function public.has_product(p_product_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (
    select 1 from public.product_owner_ids(p_product_id) u where u = auth.uid()
  );
$$;
revoke all on function public.has_product(uuid) from public, anon;
grant execute on function public.has_product(uuid) to authenticated;

-- Everyone sees public products; a private one only the people who have it (and admins).
drop policy if exists catalog_read on public.products;
create policy catalog_read on public.products for select to authenticated
  using (is_public or public.has_product(id) or public.is_admin());

-- Shades, sizes and shops follow their product.
drop policy if exists catalog_read on public.product_variants;
create policy catalog_read on public.product_variants for select to authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
drop policy if exists catalog_read on public.product_links;
create policy catalog_read on public.product_links for select to authenticated
  using (exists (select 1 from public.products p where p.id = product_id));

-- Top rated lists public products only (it runs as definer, so the policy doesn't apply).
create or replace function public.top_rated_products(p_limit integer default 5, p_min_ratings integer default 3)
returns table (product_id uuid, product_name text, brand_name text, category public.product_category, image_url text,
               average numeric, ratings integer)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, b.name, p.category, p.image_url, round(avg(r.rating)::numeric, 1), count(*)::int
    from public.product_reviews r
    join public.products p on p.id = r.product_id
    join public.brands b on b.id = p.brand_id
   where p.catalog_status = 'active' and p.is_public
   group by p.id, b.name
  having count(*) >= greatest(coalesce(p_min_ratings, 3), 1)
   order by avg(r.rating) desc, count(*) desc, p.name
   limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;

-- New products people add start private. (add_to_catalogue inserts them; a trigger keeps that
-- one rule out of its long body.) Admins creating or approving products publish them directly.
create or replace function public.products_start_private()
returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.is_public := false;
    new.published_at := null;
  else
    new.published_at := coalesce(new.published_at, now());
  end if;
  return new;
end $$;
drop trigger if exists products_start_private on public.products;
create trigger products_start_private before insert on public.products
  for each row execute function public.products_start_private();

-- To publish: private products, waiting for a decision or kept private, with what may need a look.
create or replace function public.admin_private_products(p_kept boolean default false)
returns table (
  product_id uuid, name text, brand_name text, category public.product_category, image_url text,
  image_needs_review boolean, created_at timestamptz, owners int, added_by text, variants text,
  shops text, short_name boolean, has_sent_photo boolean, duplicate_id uuid, duplicate_name text,
  duplicate_image text, kept_private_at timestamptz, kept_private_note text,
  more_owners int, name_changed boolean, photo_added boolean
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
           coalesce(not pr.kept_private_had_photo and pr.image_url is not null, false)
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

create or replace function public.admin_count_to_publish()
returns integer
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return (select count(*)::int from public.products
           where not is_public and kept_private_at is null and catalog_status = 'active');
end $$;
revoke all on function public.admin_count_to_publish() from public, anon;
grant execute on function public.admin_count_to_publish() to authenticated;

-- Publish: everyone can find it; the people who have it see it on Home.
create or replace function public.admin_publish_product(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  perform public.assert_admin();
  update public.products
     set is_public = true, published_at = now(), kept_private_at = null, kept_private_note = null,
         kept_private_owners = null, kept_private_name = null, kept_private_had_photo = null
   where id = p_id and not is_public
  returning name into v_name;
  if v_name is null then
    if not exists (select 1 from public.products where id = p_id) then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    return; -- already public
  end if;
  insert into public.product_events (library_item_id, user_id, event_type, to_status)
  select li.id, li.user_id, 'catalogued', li.ownership_status
    from public.library_items li
   where li.catalog_variant_id in (select v.id from public.product_variants v where v.product_id = p_id)
      or li.personal_product_id in (
        select pp.id from public.personal_products pp
          join public.product_variants v on v.id = pp.linked_variant_id where v.product_id = p_id);
  perform public.record_admin_action('product.published', 'product', p_id, 'Published ' || v_name);
end $$;
revoke all on function public.admin_publish_product(uuid) from public, anon;
grant execute on function public.admin_publish_product(uuid) to authenticated;

-- Keep private: it stays with the people who have it; remember how it was, for the hints.
create or replace function public.admin_keep_private(p_id uuid, p_note text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  perform public.assert_admin();
  update public.products pr
     set is_public = false, published_at = null, kept_private_at = now(),
         kept_private_note = nullif(btrim(left(p_note, 200)), ''),
         kept_private_owners = (select count(*)::int from public.product_owner_ids(pr.id)),
         kept_private_name = pr.name,
         kept_private_had_photo = pr.image_url is not null
   where id = p_id
  returning name into v_name;
  if v_name is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public.record_admin_action('product.kept_private', 'product', p_id, 'Kept ' || v_name || ' private');
end $$;
revoke all on function public.admin_keep_private(uuid, text) from public, anon;
grant execute on function public.admin_keep_private(uuid, text) to authenticated;
