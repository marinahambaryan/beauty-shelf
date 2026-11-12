-- Beauty Shelf — Search: "Top rated" instead of "Most saved this week".
--
-- Counting what people save would describe private libraries: with few users, "most
-- saved" can reveal what one person keeps. Ratings are already public (D25), so Search's
-- idle screen shows the best-rated catalogue products instead, once enough people rated
-- them that the average means something (D26).

create or replace function public.top_rated_products(p_limit int default 5, p_min_ratings int default 3)
returns table (product_id uuid, product_name text, brand_name text, category public.product_category,
               image_url text, average numeric, ratings int)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, b.name, p.category, p.image_url, round(avg(r.rating)::numeric, 1), count(*)::int
    from public.product_reviews r
    join public.products p on p.id = r.product_id
    join public.brands b on b.id = p.brand_id
   where p.catalog_status = 'active'
   group by p.id, b.name
  having count(*) >= greatest(coalesce(p_min_ratings, 3), 1)
   order by avg(r.rating) desc, count(*) desc, p.name
   limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;

revoke all on function public.top_rated_products(int, int) from public, anon;
grant execute on function public.top_rated_products(int, int) to authenticated;
