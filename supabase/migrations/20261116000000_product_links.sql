-- Beauty Shelf — add a product from a shop link (DECISIONS.md D34).
--
-- 1. A product added by hand can keep the page it came from (source_url), so Buy again can
--    open the shop. Only http(s) links, at most 2000 characters.
-- 2. create_personal_product takes the link, and whether the photo is the shop's, as
--    optional last arguments. A shop's photo stays private: it is never copied into a
--    catalogue submission, and replacing the photo clears the mark.
-- 3. Reading a shop page runs in the product-from-link Edge Function. claim_link_lookup()
--    caps how often one person can ask for that: 30 lookups an hour.

alter table public.personal_products
  add column if not exists source_url text
  check (source_url is null or (char_length(source_url) <= 2000 and source_url ~* '^https?://[^\s]+$'));

alter table public.personal_products
  add column if not exists image_from_shop boolean not null default false;

-- Marking a photo as the shop's only ever makes it more private, so people may set it themselves.
grant insert (source_url, image_from_shop), update (source_url) on public.personal_products to authenticated;

create or replace function public.personal_products_photo_changed()
returns trigger language plpgsql as $$
begin
  if new.image_path is distinct from old.image_path then
    new.image_from_shop := false;
  end if;
  return new;
end $$;
create or replace trigger personal_products_photo_changed before update of image_path on public.personal_products
  for each row execute function public.personal_products_photo_changed();

drop function if exists public.create_personal_product(text, text, public.product_category, public.ownership_status, text, text, text);
create or replace function public.create_personal_product(
  p_brand_name text,
  p_name text,
  p_category public.product_category,
  p_status public.ownership_status,
  p_variant_label text default null,
  p_notes text default null,
  p_image_path text default null,
  p_source_url text default null,
  p_image_from_shop boolean default false
)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_pp uuid;
  v_li uuid;
begin
  insert into personal_products (brand_name, name, category, variant_label, image_path, source_url, image_from_shop)
  values (btrim(p_brand_name), btrim(p_name), p_category, nullif(btrim(p_variant_label), ''), p_image_path,
          nullif(btrim(p_source_url), ''), coalesce(p_image_from_shop, false) and p_image_path is not null)
  returning id into v_pp;

  insert into library_items (personal_product_id, ownership_status, notes)
  values (v_pp, p_status, nullif(btrim(p_notes), ''))
  returning id into v_li;
  return v_li;
end $$;
revoke execute on function public.create_personal_product(text, text, public.product_category, public.ownership_status, text, text, text, text, boolean) from public, anon;
grant execute on function public.create_personal_product(text, text, public.product_category, public.ownership_status, text, text, text, text, boolean) to authenticated;

-- Lookups per person; nobody reads this table directly.
create table if not exists public.link_lookups (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists link_lookups_user_at on public.link_lookups (user_id, at desc);
alter table public.link_lookups enable row level security;
revoke all on public.link_lookups from public, anon, authenticated;

-- Counts this person's lookups in the last hour and records one more, or refuses.
create or replace function public.claim_link_lookup()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_recent int;
begin
  if v_uid is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  delete from link_lookups where user_id = v_uid and at < now() - interval '1 day';
  select count(*) into v_recent from link_lookups where user_id = v_uid and at > now() - interval '1 hour';
  if v_recent >= 30 then
    raise exception 'too_many_lookups' using errcode = 'P0001';
  end if;
  insert into link_lookups (user_id) values (v_uid);
end $$;
revoke execute on function public.claim_link_lookup() from public, anon;
grant execute on function public.claim_link_lookup() to authenticated;

-- Sending a product to the catalogue leaves a shop's photo behind.
create or replace function public.submit_personal_product(p_personal_product_id uuid, p_note text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  p public.personal_products;
  v_id uuid;
begin
  select * into p from public.personal_products
   where id = p_personal_product_id and user_id = auth.uid();
  if p.id is null then
    raise exception 'product not found' using errcode = 'P0002';
  end if;
  if p.linked_variant_id is not null then
    raise exception 'already_in_catalogue' using errcode = 'P0001', hint = 'This product is already in the catalogue.';
  end if;
  if (select count(*) from public.catalog_submissions s
       where s.user_id = auth.uid() and s.status = 'pending') >= 20 then
    raise exception 'too_many_pending' using errcode = 'P0001',
      hint = 'You have 20 products waiting for review. Try again once some are reviewed.';
  end if;

  insert into public.catalog_submissions
    (user_id, personal_product_id, brand_name, name, category, variant_label, image_path, note)
  values (p.user_id, p.id, p.brand_name, p.name, p.category, p.variant_label,
          case when p.image_from_shop then null else p.image_path end, nullif(btrim(p_note), ''))
  on conflict (personal_product_id) where status = 'pending' do nothing
  returning id into v_id;

  if v_id is null then
    select s.id into v_id from public.catalog_submissions s
     where s.personal_product_id = p.id and s.status = 'pending';
  end if;
  return v_id;
end $$;
