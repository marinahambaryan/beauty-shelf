-- D101 · Admins see who wrote a review.
-- The Reviews page showed the review but not its author (D25), so one person rating
-- everything, or rating what they never had, couldn't be spotted. Admins already see
-- people's emails (People, Recently added). admin_list_reviews now also returns the
-- author (id, review name, email), how many ratings they've posted, and whether they
-- have the product: 'owned' (Have), 'finished' (Empties), 'wishlist' (only Want) or
-- null (not in their library). Stars-only ratings are listed too, and the list can be
-- narrowed to one person. Libraries stay private: only this one product's status shows.

drop function if exists public.admin_list_reviews(int, int);

create or replace function public.admin_list_reviews(
  p_limit int default 50, p_offset int default 0, p_user_id uuid default null)
returns table (id uuid, product_id uuid, product_name text, rating smallint, body text, updated_at timestamptz,
               user_id uuid, author_name text, author_email text, author_ratings int, has_it text)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select r.id, r.product_id, p.name, r.rating, r.body, r.updated_at,
           r.user_id, nullif(btrim(pr.display_name), ''), u.email::text,
           (select count(*)::int from public.product_reviews x where x.user_id = r.user_id),
           (select s.status::text from (
               select li.ownership_status as status from public.library_items li
                 join public.product_variants v on v.id = li.catalog_variant_id
                where li.user_id = r.user_id and v.product_id = r.product_id
               union all
               select li.ownership_status from public.library_items li
                 join public.personal_products pp on pp.id = li.personal_product_id
                 join public.product_variants v on v.id = pp.linked_variant_id
                where li.user_id = r.user_id and v.product_id = r.product_id
             ) s
            order by case s.status when 'owned' then 0 when 'finished' then 1 else 2 end
            limit 1)
      from public.product_reviews r
      join public.products p on p.id = r.product_id
      left join public.profiles pr on pr.id = r.user_id
      left join auth.users u on u.id = r.user_id
     where p_user_id is null or r.user_id = p_user_id
     order by r.updated_at desc, r.id
     limit least(greatest(coalesce(p_limit, 50), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0);
end $$;

revoke all on function public.admin_list_reviews(int, int, uuid) from public, anon;
grant execute on function public.admin_list_reviews(int, int, uuid) to authenticated;
