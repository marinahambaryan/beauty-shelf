-- Beauty Shelf — a public product stays in the catalogue (DECISIONS.md D125).
--
-- When you remove a product you added and nobody else has it, the catalogue product goes too
-- (D81), so an add that was undone leaves nothing behind. That rule is older than publishing
-- (D88) and never looked at it: removing a product an admin had published took it out of the
-- catalogue for everyone, while the app says "It stays in Beauty Shelf". Now only a private one goes.

create or replace function public.forget_unused_added_product()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not old.added_directly or not old.new_product or old.product_id is null then return old; end if;
  if exists (select 1 from public.products p where p.id = old.product_id and p.is_public)
     or exists (select 1 from public.library_items li join public.product_variants v on v.id = li.catalog_variant_id
              where v.product_id = old.product_id)
     or exists (select 1 from public.personal_products pp join public.product_variants v on v.id = pp.linked_variant_id
                 where v.product_id = old.product_id and pp.id <> old.personal_product_id)
     or exists (select 1 from public.collection_items ci join public.product_variants v on v.id = ci.catalog_variant_id
                 where v.product_id = old.product_id)
     or exists (select 1 from public.product_reviews r where r.product_id = old.product_id)
     or exists (select 1 from public.catalog_submissions s where s.product_id = old.product_id and s.id <> old.id) then
    return old;
  end if;
  update public.personal_products set linked_variant_id = null
   where linked_variant_id in (select id from public.product_variants where product_id = old.product_id);
  delete from public.product_variants where product_id = old.product_id;
  delete from public.products where id = old.product_id;
  return old;
end $$;
revoke all on function public.forget_unused_added_product() from public, anon, authenticated;
