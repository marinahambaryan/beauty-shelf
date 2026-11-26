-- Beauty Shelf — approving a product can leave the person's own photo on their shelf (D63, D70).
--
-- Once a product someone added is in the catalogue, their shelf shows the catalogue photo
-- instead of their Polaroid, unless library_items.keep_own_photo is set (they can switch it on
-- the product's page). A reviewer who approves or links it can set it for them, for when the
-- catalogue photo is a packshot but their own photo is what they'd want to see.

create or replace function public.admin_keep_their_polaroid(p_submission_id uuid)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  s public.catalog_submissions;
  v_count integer;
begin
  perform public.assert_admin();
  select * into s from public.catalog_submissions where id = p_submission_id;
  if s.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if s.status <> 'approved' then
    raise exception 'not_approved' using errcode = 'P0001', hint = 'Add it to the catalogue first.';
  end if;
  update public.library_items
     set keep_own_photo = true
   where personal_product_id = s.personal_product_id
     and user_id = s.user_id
     and (photo_path is not null or exists (
       select 1 from public.personal_products p where p.id = s.personal_product_id and p.image_path is not null));
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.admin_keep_their_polaroid(uuid) from public, anon;
grant execute on function public.admin_keep_their_polaroid(uuid) to authenticated;
