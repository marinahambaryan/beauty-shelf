-- Beauty Shelf — where to buy a catalogue product, and choosing its photo in the admin (D44).
--
-- product_links: a product can have several shop links, in the admin's order. Everyone signed in
-- can read them; only admins change them, through the functions below.
-- admin_set_product_image: sets the photo together with its credit, and clears the "weak photo"
-- flag, so a replaced Open Beauty Facts photo doesn't keep the old credit.

create table if not exists public.product_links (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  url text not null check (url ~ '^https://[^\s/]+\.[^\s/]+' and char_length(url) <= 2000),
  shop text not null check (char_length(btrim(shop)) between 1 and 80),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (product_id, url)
);
create index if not exists product_links_product on public.product_links (product_id, sort_order);

alter table public.product_links enable row level security;
revoke all on public.product_links from anon, authenticated;
grant select on public.product_links to authenticated;
drop policy if exists catalog_read on public.product_links;
create policy catalog_read on public.product_links for select to authenticated using (true);

-- Add (p_id null) or edit a link. New links go to the end.
create or replace function public.admin_save_product_link(p_id uuid, p_product_id uuid, p_url text, p_shop text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_name text;
  v_url text := btrim(p_url);
  v_shop text := btrim(p_shop);
begin
  perform public.assert_admin();
  if v_url !~ '^https://[^\s/]+\.[^\s/]+' or char_length(v_url) > 2000 then
    raise exception 'bad_link' using errcode = '22023', hint = 'Use the full https:// address of the shop page.';
  end if;
  if char_length(v_shop) not between 1 and 80 then
    raise exception 'bad_shop' using errcode = '22023', hint = 'Name the shop, up to 80 characters.';
  end if;
  select name into v_name from public.products where id = p_product_id;
  if v_name is null then raise exception 'not_found' using errcode = 'P0002'; end if;

  if p_id is null then
    insert into public.product_links (product_id, url, shop, sort_order)
    values (p_product_id, v_url, v_shop,
            coalesce((select max(sort_order) + 1 from public.product_links where product_id = p_product_id), 0))
    on conflict (product_id, url) do update set shop = excluded.shop
    returning id into v_id;
    perform public.record_admin_action('product.updated', 'product', p_product_id, 'Added a ' || v_shop || ' link to ' || v_name);
  else
    update public.product_links set url = v_url, shop = v_shop
     where id = p_id and product_id = p_product_id
    returning id into v_id;
    if v_id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
    perform public.record_admin_action('product.updated', 'product', p_product_id, 'Changed the ' || v_shop || ' link on ' || v_name);
  end if;
  return v_id;
exception when unique_violation then
  raise exception 'duplicate_link' using errcode = '23505', hint = 'This product already has that link.';
end $$;

create or replace function public.admin_delete_product_link(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_product uuid;
  v_shop text;
begin
  perform public.assert_admin();
  delete from public.product_links where id = p_id returning product_id, shop into v_product, v_shop;
  if v_product is not null then
    perform public.record_admin_action('product.updated', 'product', v_product,
      'Removed the ' || v_shop || ' link from ' || (select name from public.products where id = v_product));
  end if;
end $$;

-- Swap a link with its neighbour: p_step -1 moves it up, 1 down.
create or replace function public.admin_move_product_link(p_id uuid, p_step int)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_product uuid;
  v_ids uuid[];
  v_at int;
  v_to int;
begin
  perform public.assert_admin();
  select product_id into v_product from public.product_links where id = p_id;
  if v_product is null then return; end if;
  select array_agg(id order by sort_order, created_at) into v_ids from public.product_links where product_id = v_product;
  v_at := array_position(v_ids, p_id);
  v_to := v_at + sign(p_step)::int;
  if v_to < 1 or v_to > cardinality(v_ids) then return; end if;
  v_ids[v_at] := v_ids[v_to];
  v_ids[v_to] := p_id;
  update public.product_links l set sort_order = x.ord - 1
    from unnest(v_ids) with ordinality as x(id, ord) where l.id = x.id;
end $$;

-- The photo and its credit together (null credit for the team's own or a brand-approved photo).
create or replace function public.admin_set_product_image(p_id uuid, p_image_url text, p_credit text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  perform public.assert_admin();
  if p_image_url is null or p_image_url !~ '^catalog-images/[A-Za-z0-9._-]+$' then
    raise exception 'bad_image' using errcode = '22023';
  end if;
  update public.products
     set image_url = p_image_url,
         image_credit = nullif(btrim(left(p_credit, 200)), ''),
         image_needs_review = false
   where id = p_id
  returning name into v_name;
  if v_name is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public.record_admin_action('product.updated', 'product', p_id, 'Changed the photo of ' || v_name);
end $$;

-- Removing the photo removes its credit too.
create or replace function public.admin_clear_product_image(p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
begin
  perform public.assert_admin();
  update public.products set image_url = null, image_credit = null, image_needs_review = false
   where id = p_id returning name into v_name;
  perform public.record_admin_action('product.updated', 'product', p_id, 'Removed the image from ' || v_name);
end $$;

-- The admin product page also lists the shop links.
create or replace function public.admin_get_product(p_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  perform public.assert_admin();
  select to_jsonb(p) - 'search_text' || jsonb_build_object(
    'brand_name', b.name,
    'variants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pv.id, 'label', pv.label, 'shade_name', pv.shade_name, 'size_label', pv.size_label,
        'barcode', pv.barcode, 'is_default', pv.is_default,
        'in_libraries', (select count(*) from public.library_items li where li.catalog_variant_id = pv.id)
      ) order by pv.sort_order, pv.label)
      from public.product_variants pv where pv.product_id = p.id
    ), '[]'::jsonb),
    'links', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'url', l.url, 'shop', l.shop) order by l.sort_order, l.created_at)
      from public.product_links l where l.product_id = p.id
    ), '[]'::jsonb)
  ) into v
  from public.products p join public.brands b on b.id = p.brand_id
  where p.id = p_id;
  return v;
end $$;

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('admin_save_product_link', 'admin_delete_product_link', 'admin_move_product_link',
                        'admin_set_product_image', 'admin_clear_product_image', 'admin_get_product')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
