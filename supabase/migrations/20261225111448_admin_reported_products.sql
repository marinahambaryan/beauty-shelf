-- Every catalogue product with open reports, newest report first, with the reasons (D123).
-- "Recently added" only lists products people added themselves, so reports on the rest were never seen.
create or replace function public.admin_reported_products()
returns table (
  product_id uuid, brand_name text, name text, category public.product_category, image_url text,
  catalog_status public.catalog_status, reasons text[], last_reported_at timestamptz
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select pr.id, b.name, pr.name, pr.category, pr.image_url, pr.catalog_status,
           array_agg(r.reason order by r.created_at desc), max(r.created_at)
      from public.product_reports r
      join public.products pr on pr.id = r.product_id
      join public.brands b on b.id = pr.brand_id
     where r.resolved_at is null
     group by pr.id, b.name
     order by max(r.created_at) desc;
end $$;
revoke all on function public.admin_reported_products() from public, anon;
grant execute on function public.admin_reported_products() to authenticated;
