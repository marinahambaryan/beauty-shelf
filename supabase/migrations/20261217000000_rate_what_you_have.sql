-- D100 · Rate what you have.
-- A public rating or review can only be posted by someone who has the product: in Have or
-- Empties, archived or not (a "didn't suit" product is worth a review). Want alone isn't
-- enough. It counts through any shade or size, and through a product you added yourself
-- that's linked to the catalogue. Checked when the review is first posted: editing or
-- deleting your own review stays open after the product leaves your library.

create or replace function public.can_rate_product(p_product_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (
      select 1 from public.library_items li
        join public.product_variants v on v.id = li.catalog_variant_id
       where li.user_id = auth.uid() and v.product_id = p_product_id
         and li.ownership_status in ('owned', 'finished')
    )
    or exists (
      select 1 from public.library_items li
        join public.personal_products pp on pp.id = li.personal_product_id
        join public.product_variants v on v.id = pp.linked_variant_id
       where li.user_id = auth.uid() and v.product_id = p_product_id
         and li.ownership_status in ('owned', 'finished')
    )
  );
$$;
revoke all on function public.can_rate_product(uuid) from public, anon;
grant execute on function public.can_rate_product(uuid) to authenticated;

create or replace function public.product_reviews_rules()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.body := nullif(btrim(new.body), '');
  if tg_op = 'INSERT' then
    if not public.can_rate_product(new.product_id) then
      raise exception 'rate_what_you_have' using errcode = 'P0001',
        hint = 'Add it to Have or Empties to rate it.';
    end if;
    if not exists (
      select 1 from public.profiles p where p.id = new.user_id and nullif(btrim(p.display_name), '') is not null
    ) then
      raise exception 'display_name_required' using errcode = 'P0001',
        hint = 'Add the name your reviews show before posting.';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.product_reviews_rules() from public, anon, authenticated;

-- The two lookups above, and has_product(), go through these.
create index if not exists library_items_catalog_variant on public.library_items (catalog_variant_id)
  where catalog_variant_id is not null;
create index if not exists personal_products_linked_variant on public.personal_products (linked_variant_id)
  where linked_variant_id is not null;
