-- Beauty Shelf — Top rated only lists products people like.
--
-- Three ratings were enough, whatever the stars: with a small catalogue, a product with three
-- 1-star ratings was listed. Now the average has to be 4.0 or more, as shown (3.95 shows as 4.0).
-- Nothing else changes; with none that good, Search leaves Top rated out.

create or replace function public.top_rated_products(p_limit int default 5, p_min_ratings int default 3)
returns table (
  product_id uuid, product_name text, brand_name text, category public.product_category,
  image_url text, average numeric, ratings int
)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, b.name, p.category, p.image_url, round(avg(r.rating)::numeric, 1), count(*)::int
    from public.product_reviews r
    join public.products p on p.id = r.product_id
    join public.brands b on b.id = p.brand_id
   where p.catalog_status = 'active' and p.is_public
   group by p.id, b.name
  having count(*) >= greatest(coalesce(p_min_ratings, 3), 1)
     and round(avg(r.rating)::numeric, 1) >= 4
   order by avg(r.rating) desc, count(*) desc, p.name
   limit least(greatest(coalesce(p_limit, 5), 1), 20);
$$;
