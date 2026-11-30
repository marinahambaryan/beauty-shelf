-- Beauty Shelf — shade and size are two fields on a product you add yourself (DECISIONS.md D76).
--
-- A product can come in several shades and several sizes (foundation 120 in 30 ml and 15 ml).
-- The catalogue's variants already keep shade_name and size_label apart; products added by
-- hand had one "Shade or size" text. They now have both, and variant_label stays as the two
-- read together ("120 · 30 ml") for everything that shows it, kept in step by a trigger.

alter table public.personal_products
  add column if not exists shade_name text check (shade_name is null or char_length(shade_name) between 1 and 120),
  add column if not exists size_label text check (size_label is null or char_length(size_label) between 1 and 60);

grant insert (shade_name, size_label), update (shade_name, size_label) on public.personal_products to authenticated;

-- What was there: a size on its own ("50 ml", "1.7 fl oz") becomes the size, anything else the shade.
update public.personal_products
   set size_label = btrim(variant_label)
 where variant_label is not null and shade_name is null and size_label is null
   and variant_label ~* '^\s*[0-9]+([.,][0-9]+)?\s?(ml|l|g|kg|mg|oz|fl\.?\s?oz|floz|pcs?|pieces?)\s*$';
update public.personal_products
   set shade_name = btrim(variant_label)
 where variant_label is not null and shade_name is null and size_label is null;

create or replace function public.personal_products_variant_label()
returns trigger language plpgsql set search_path = public as $$
begin
  new.shade_name := nullif(btrim(new.shade_name), '');
  new.size_label := nullif(btrim(new.size_label), '');
  if new.shade_name is not null or new.size_label is not null then
    new.variant_label := concat_ws(' · ', new.shade_name, new.size_label);
  elsif tg_op = 'UPDATE' and (old.shade_name is not null or old.size_label is not null) then
    new.variant_label := null;
  end if;
  return new;
end $$;
drop trigger if exists personal_products_variant_label on public.personal_products;
create trigger personal_products_variant_label before insert or update of shade_name, size_label
  on public.personal_products for each row execute function public.personal_products_variant_label();

drop function if exists public.create_personal_product(text, text, public.product_category, public.ownership_status, text, text, text, text, boolean);
create or replace function public.create_personal_product(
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
  p_size_label text default null
)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_pp uuid;
  v_li uuid;
begin
  insert into personal_products (brand_name, name, category, variant_label, shade_name, size_label, image_path, source_url, image_from_shop)
  values (btrim(p_brand_name), btrim(p_name), p_category, nullif(btrim(p_variant_label), ''),
          nullif(btrim(p_shade_name), ''), nullif(btrim(p_size_label), ''), p_image_path,
          nullif(btrim(p_source_url), ''), coalesce(p_image_from_shop, false) and p_image_path is not null)
  returning id into v_pp;

  insert into library_items (personal_product_id, ownership_status, notes)
  values (v_pp, p_status, nullif(btrim(p_notes), ''))
  returning id into v_li;
  return v_li;
end $$;
revoke execute on function public.create_personal_product(text, text, public.product_category, public.ownership_status, text, text, text, text, boolean, text, text) from public, anon;
grant execute on function public.create_personal_product(text, text, public.product_category, public.ownership_status, text, text, text, text, boolean, text, text) to authenticated;
