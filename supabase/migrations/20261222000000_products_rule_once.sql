-- D105 · Products' read rule looks up your products once per query.
-- The rule was `is_public or has_product(id) or is_admin()`: Postgres ran has_product(), a
-- lookup in your library, separately for every private product a query touched. On a copy
-- with 50,000 products (5,000 private) a search took ~600 ms, and Search makes two (results
-- and the count). my_product_ids() gives every product you have, through any shade or size
-- or a product you added that's linked to the catalogue, in one lookup; wrapped in a
-- sub-select it runs once per query, as does is_admin(). Same copy: 30–45 ms. Who sees what
-- doesn't change. has_product() stays for the functions that use it.

create or replace function public.my_product_ids()
returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct x), '{}') from (
    select v.product_id as x
      from public.library_items li join public.product_variants v on v.id = li.catalog_variant_id
     where li.user_id = auth.uid()
    union all
    select v.product_id
      from public.library_items li
      join public.personal_products pp on pp.id = li.personal_product_id
      join public.product_variants v on v.id = pp.linked_variant_id
     where li.user_id = auth.uid()
  ) s;
$$;
revoke all on function public.my_product_ids() from public, anon;
grant execute on function public.my_product_ids() to authenticated;

drop policy if exists catalog_read on public.products;
create policy catalog_read on public.products for select to authenticated
  using (
    is_public
    or id = any (coalesce((select public.my_product_ids()), '{}'))
    or (select public.is_admin())
  );
