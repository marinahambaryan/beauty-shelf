-- D104 · Three small fixes from the 11 Dec test pass.
-- 1. Stars without a name. A stars-only rating never shows a name, so posting one no longer
--    needs a display name; a written review still does, also when text is added to stars later.
-- 2. The Empties date is the phone's. Adding straight to Empties ("Used it up already?",
--    New product → Empties) let the database stamp current_date, which is UTC: in Yerevan,
--    from midnight to 4 am, that's yesterday. Both add functions now take the day from the app
--    (p_finished_at); without it the database still stamps its own. A date more than a day
--    ahead of the server's is taken as the server's.
-- 3. A sign-up name cut at 60 characters is trimmed after cutting, and names saved with a
--    space at either end are trimmed.

create or replace function public.product_reviews_rules()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.body := nullif(btrim(new.body), '');
  if tg_op = 'INSERT' and not public.can_rate_product(new.product_id) then
    raise exception 'rate_what_you_have' using errcode = 'P0001',
      hint = 'Add it to Have or Empties to rate it.';
  end if;
  if new.body is not null and (tg_op = 'INSERT' or old.body is null) and not exists (
    select 1 from public.profiles p where p.id = new.user_id and nullif(btrim(p.display_name), '') is not null
  ) then
    raise exception 'display_name_required' using errcode = 'P0001',
      hint = 'Add the name your reviews show before posting.';
  end if;
  return new;
end $$;
revoke all on function public.product_reviews_rules() from public, anon, authenticated;

drop function if exists public.add_variant_to_library(uuid, public.ownership_status, public.usage_status, text);
create function public.add_variant_to_library(
  p_variant_id uuid,
  p_status public.ownership_status,
  p_usage public.usage_status default null,
  p_notes text default null,
  p_finished_at date default null
)
returns table (library_item_id uuid, created boolean)
language plpgsql set search_path = public as $$
declare
  v_id uuid;
begin
  insert into library_items (catalog_variant_id, ownership_status, usage_status, notes, finished_at)
  values (p_variant_id, p_status, p_usage, nullif(btrim(p_notes), ''),
          case when p_status = 'finished' and p_finished_at is not null then least(p_finished_at, current_date + 1) end)
  on conflict (user_id, catalog_variant_id) where catalog_variant_id is not null do nothing
  returning id into v_id;

  if v_id is not null then
    return query select v_id, true;
  else
    return query select li.id, false from library_items li
      where li.user_id = auth.uid() and li.catalog_variant_id = p_variant_id;
  end if;
end $$;
revoke all on function public.add_variant_to_library(uuid, public.ownership_status, public.usage_status, text, date) from public, anon;
grant execute on function public.add_variant_to_library(uuid, public.ownership_status, public.usage_status, text, date) to authenticated;

drop function if exists public.create_personal_product(text, text, public.product_category, public.ownership_status, text, text, text, text, boolean, text, text);
create function public.create_personal_product(
  p_brand_name text,
  p_name text,
  p_category public.product_category,
  p_status public.ownership_status,
  p_variant_label text default null,
  p_notes text default null,
  p_image_path text default null,
  p_source_url text default null,
  p_image_from_shop boolean default false,
  p_shade_name text default null,
  p_size_label text default null,
  p_finished_at date default null
)
returns uuid
language plpgsql set search_path = public as $$
declare
  v_pp uuid;
  v_li uuid;
begin
  insert into personal_products (brand_name, name, category, variant_label, shade_name, size_label, image_path, source_url, image_from_shop)
  values (btrim(p_brand_name), btrim(p_name), p_category, nullif(btrim(p_variant_label), ''),
          nullif(btrim(p_shade_name), ''), nullif(btrim(p_size_label), ''), p_image_path,
          nullif(btrim(p_source_url), ''), coalesce(p_image_from_shop, false) and p_image_path is not null)
  returning id into v_pp;

  insert into library_items (personal_product_id, ownership_status, notes, finished_at)
  values (v_pp, p_status, nullif(btrim(p_notes), ''),
          case when p_status = 'finished' and p_finished_at is not null then least(p_finished_at, current_date + 1) end)
  returning id into v_li;
  return v_li;
end $$;
revoke all on function public.create_personal_product(text, text, public.product_category, public.ownership_status, text, text, text, text, boolean, text, text, date) from public, anon;
grant execute on function public.create_personal_product(text, text, public.product_category, public.ownership_status, text, text, text, text, boolean, text, text, date) to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_name text := nullif(btrim(left(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), 60)), '');
begin
  insert into public.profiles (id, display_name) values (new.id, v_name) on conflict do nothing;
  insert into public.collections (user_id, type, name)
  values (new.id, 'shopping', 'Shopping List') on conflict do nothing;
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

update public.profiles set display_name = nullif(btrim(display_name), '')
 where display_name is distinct from nullif(btrim(display_name), '');
