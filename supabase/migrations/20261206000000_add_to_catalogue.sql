-- Beauty Shelf — a product you add goes straight into the catalogue (DECISIONS.md D81).
--
-- No review step any more: add_to_catalogue finds the brand, the product and the shade or size,
-- or creates them, and links the person's own entry to it. The catalogue photo stays empty (the
-- drawing shows) until an admin adds one: a photo found online is only ever the person's own
-- Polaroid, never the catalogue's. Each add is kept as an approved catalog_submissions row marked
-- added_directly, so admins see it under "Recently added" and can fix, merge or remove it.
-- People can report a catalogue product; reports show there too.

alter table public.catalog_submissions
  add column if not exists added_directly boolean not null default false,
  add column if not exists new_product boolean not null default false;
create index if not exists catalog_submissions_added on public.catalog_submissions (created_at desc) where added_directly;

create or replace function public.add_to_catalogue(
  p_personal_product_id uuid,
  p_links jsonb default null,
  p_share_photo boolean default null,
  p_page_image_urls text[] default null,
  p_barcode text default null
)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  p public.personal_products;
  v_brand uuid;
  v_product uuid;
  v_variant uuid;
  v_new boolean := false;
  v_label text;
  v_barcode text := case when p_barcode ~ '^[0-9]{8,14}$' then p_barcode end;
  v_photo text;
  v_images text[];
  l jsonb;
  v_url text;
  v_shop text;
  v_links int := 0;
begin
  select * into p from public.personal_products
   where id = p_personal_product_id and user_id = auth.uid();
  if p.id is null then
    raise exception 'product not found' using errcode = 'P0002';
  end if;
  if p.linked_variant_id is not null then
    select v.product_id into v_product from public.product_variants v where v.id = p.linked_variant_id;
    return v_product;
  end if;
  if (select count(*) from public.catalog_submissions s
       where s.user_id = auth.uid() and s.added_directly and s.created_at > now() - interval '1 day') >= 40 then
    raise exception 'too_many_added' using errcode = 'P0001',
      hint = 'You added a lot today. It''s in your products; try adding it to Beauty Shelf tomorrow.';
  end if;

  v_brand := public.ensure_brand(p.brand_name);
  select pr.id into v_product from public.products pr
   where pr.brand_id = v_brand and lower(pr.name) = lower(btrim(p.name))
   order by (pr.catalog_status = 'active') desc, pr.created_at
   limit 1;
  if v_product is null then
    insert into public.products (brand_id, name, category)
    values (v_brand, btrim(p.name), p.category)
    on conflict (brand_id, name) do nothing
    returning id into v_product;
    if v_product is null then
      select pr.id into v_product from public.products pr where pr.brand_id = v_brand and pr.name = btrim(p.name);
    else
      v_new := true;
    end if;
  end if;

  v_label := nullif(btrim(p.variant_label), '');
  if v_label is not null then
    select v.id into v_variant from public.product_variants v
     where v.product_id = v_product and lower(v.label) = lower(v_label);
    if v_variant is null then
      insert into public.product_variants (product_id, label, shade_name, size_label, sort_order, barcode)
      values (v_product, v_label, p.shade_name, p.size_label,
              coalesce((select max(sort_order) + 1 from public.product_variants where product_id = v_product), 1),
              case when not exists (select 1 from public.product_variants x where x.barcode = v_barcode) then v_barcode end)
      returning id into v_variant;
    end if;
  else
    select v.id into v_variant from public.product_variants v where v.product_id = v_product and v.is_default;
    if v_variant is null then
      insert into public.product_variants (product_id, is_default, barcode)
      values (v_product, true,
              case when not exists (select 1 from public.product_variants x where x.barcode = v_barcode) then v_barcode end)
      returning id into v_variant;
    end if;
  end if;

  -- Shops the person chose to keep from "Find it online": links only, never their photos.
  if jsonb_typeof(p_links) = 'array' then
    for l in select * from jsonb_array_elements(p_links) loop
      exit when v_links >= 3;
      v_url := btrim(l->>'url');
      v_shop := btrim(l->>'shop');
      continue when v_url is null or v_url !~ '^https://[^\s/]+\.[^\s/]+' or char_length(v_url) > 2000;
      continue when v_shop is null or char_length(v_shop) not between 1 and 80;
      insert into public.product_links (product_id, url, shop, sort_order)
      values (v_product, v_url, v_shop,
              coalesce((select max(sort_order) + 1 from public.product_links where product_id = v_product), 0))
      on conflict (product_id, url) do nothing;
      v_links := v_links + 1;
    end loop;
  end if;

  select array_agg(u) into v_images
    from (select u from unnest(coalesce(p_page_image_urls, '{}')) u
           where u ~* '^https?://' and char_length(u) <= 2000 limit 6) x;
  v_photo := case when p.image_from_shop then null else p.image_path end;

  insert into public.catalog_submissions
    (user_id, personal_product_id, brand_name, name, category, variant_label, image_path,
     source_url, page_image_urls, barcode, photo_shared, status, reviewed_at, product_id, variant_id,
     added_directly, new_product)
  values (p.user_id, p.id, p.brand_name, p.name, p.category, p.variant_label, v_photo,
          p.source_url, case when p.source_url is not null then v_images end, v_barcode,
          case when v_photo is null then false else p_share_photo end,
          'approved', now(), v_product, v_variant, true, v_new);

  -- No "it's in the catalogue" card: they added it a moment ago and see it on the page.
  update public.personal_products set linked_variant_id = v_variant where id = p.id;
  return v_product;
end $$;
revoke all on function public.add_to_catalogue(uuid, jsonb, boolean, text[], text) from public, anon;
grant execute on function public.add_to_catalogue(uuid, jsonb, boolean, text[], text) to authenticated;

-- Reports from people about a catalogue product.
create table if not exists public.product_reports (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  reason text not null check (reason in ('wrong_photo', 'duplicate', 'wrong_details', 'other')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists product_reports_open on public.product_reports (product_id) where resolved_at is null;
create unique index if not exists product_reports_one_open
  on public.product_reports (product_id, user_id, reason) where resolved_at is null;
alter table public.product_reports enable row level security;
revoke all on public.product_reports from anon, authenticated;

create or replace function public.report_product(p_product_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_reason not in ('wrong_photo', 'duplicate', 'wrong_details', 'other') then
    raise exception 'bad_reason' using errcode = '22023';
  end if;
  if not exists (select 1 from public.products where id = p_product_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.product_reports where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many_reports' using errcode = 'P0001', hint = 'Thanks, that''s plenty for today.';
  end if;
  insert into public.product_reports (product_id, user_id, reason) values (p_product_id, auth.uid(), p_reason)
  on conflict (product_id, user_id, reason) where resolved_at is null do nothing;
end $$;
revoke all on function public.report_product(uuid, text) from public, anon;
grant execute on function public.report_product(uuid, text) to authenticated;

-- Recently added for the admin console, newest first, with what may need a look.
create or replace function public.admin_recently_added(p_limit int default 50, p_offset int default 0)
returns table (
  submission_id uuid, product_id uuid, brand_name text, name text, category public.product_category,
  variant_label text, image_url text, catalog_status public.catalog_status, new_product boolean,
  created_at timestamptz, added_by text, has_their_photo boolean, open_reports int,
  duplicate_id uuid, duplicate_name text
)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select s.id, pr.id, b.name, pr.name, pr.category, s.variant_label, pr.image_url, pr.catalog_status,
           s.new_product, s.created_at, u.email::text,
           s.image_path is not null and s.photo_shared is distinct from false,
           (select count(*)::int from public.product_reports r where r.product_id = pr.id and r.resolved_at is null),
           d.id, d.name
      from public.catalog_submissions s
      join public.products pr on pr.id = s.product_id
      join public.brands b on b.id = pr.brand_id
      left join auth.users u on u.id = s.user_id
      left join lateral (
        select o.id, o.name from public.products o
         where o.brand_id = pr.brand_id and o.id <> pr.id and o.catalog_status = 'active'
           and o.created_at <= pr.created_at
           and extensions.similarity(lower(o.name), lower(pr.name)) >= 0.45
         order by extensions.similarity(lower(o.name), lower(pr.name)) desc limit 1
      ) d on s.new_product
     where s.added_directly
     order by s.created_at desc
     limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end $$;
revoke all on function public.admin_recently_added(int, int) from public, anon;
grant execute on function public.admin_recently_added(int, int) to authenticated;

-- Open reports for one product, and marking them dealt with.
create or replace function public.admin_list_reports(p_product_id uuid)
returns table (id uuid, reason text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query select r.id, r.reason, r.created_at from public.product_reports r
   where r.product_id = p_product_id and r.resolved_at is null order by r.created_at desc;
end $$;
revoke all on function public.admin_list_reports(uuid) from public, anon;
grant execute on function public.admin_list_reports(uuid) to authenticated;

create or replace function public.admin_resolve_reports(p_product_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_admin();
  update public.product_reports set resolved_at = now() where product_id = p_product_id and resolved_at is null;
  perform public.record_admin_action('product.updated', 'product', p_product_id,
    'Dealt with reports on ' || (select name from public.products where id = p_product_id));
end $$;
revoke all on function public.admin_resolve_reports(uuid) from public, anon;
grant execute on function public.admin_resolve_reports(uuid) to authenticated;

-- Merge a duplicate into the product it repeats. Every shade or size moves across: one with the
-- same name joins the existing one when nobody has both; otherwise it moves over as it is.
-- Reviews, shop links and people's entries follow. The duplicate is archived, never deleted.
create or replace function public.admin_merge_products(p_from uuid, p_into uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v record;
  t uuid;
  v_from text;
  v_into text;
  v_label text;
begin
  perform public.assert_admin();
  if p_from = p_into then raise exception 'same_product' using errcode = '22023', hint = 'Choose a different product.'; end if;
  select name into v_from from public.products where id = p_from for update;
  select name into v_into from public.products where id = p_into for update;
  if v_from is null or v_into is null then raise exception 'not_found' using errcode = 'P0002'; end if;

  for v in select * from public.product_variants where product_id = p_from order by sort_order loop
    t := null;
    if v.label is null then
      select x.id into t from public.product_variants x where x.product_id = p_into and x.is_default;
    else
      select x.id into t from public.product_variants x where x.product_id = p_into and lower(x.label) = lower(v.label);
    end if;

    if t is not null
       and not exists (select 1 from public.library_items a join public.library_items b on a.user_id = b.user_id
                        where a.catalog_variant_id = v.id and b.catalog_variant_id = t)
       and not exists (select 1 from public.collection_items a join public.collection_items b on a.collection_id = b.collection_id
                        where a.catalog_variant_id = v.id and b.catalog_variant_id = t) then
      update public.library_items set catalog_variant_id = t where catalog_variant_id = v.id;
      update public.collection_items set catalog_variant_id = t where catalog_variant_id = v.id;
      update public.personal_products set linked_variant_id = t where linked_variant_id = v.id;
      update public.catalog_submissions set variant_id = t where variant_id = v.id;
      if v.barcode is not null then
        update public.product_variants set barcode = null where id = v.id;
        update public.product_variants set barcode = v.barcode where id = t and barcode is null;
      end if;
      delete from public.product_variants where id = v.id;
    else
      v_label := coalesce(v.label, 'From ' || v_from);
      if exists (select 1 from public.product_variants x where x.product_id = p_into and lower(x.label) = lower(v_label)) then
        v_label := left(v_label, 100) || ' (' || left(v.id::text, 4) || ')';
      end if;
      update public.product_variants
         set product_id = p_into, is_default = false, label = v_label,
             sort_order = coalesce((select max(sort_order) + 1 from public.product_variants where product_id = p_into), 1)
       where id = v.id;
    end if;
  end loop;

  update public.product_reviews r set product_id = p_into
   where r.product_id = p_from
     and not exists (select 1 from public.product_reviews o where o.product_id = p_into and o.user_id = r.user_id);
  insert into public.product_links (product_id, url, shop, sort_order)
  select p_into, l.url, l.shop,
         l.sort_order + coalesce((select max(sort_order) + 1 from public.product_links where product_id = p_into), 0)
    from public.product_links l where l.product_id = p_from
  on conflict (product_id, url) do nothing;
  update public.catalog_submissions set product_id = p_into where product_id = p_from;
  update public.product_reports set product_id = p_into where product_id = p_from and resolved_at is not null;
  update public.product_reports set resolved_at = now() where product_id = p_from and resolved_at is null;
  update public.products set image_url = coalesce(image_url, (select image_url from public.products where id = p_from))
   where id = p_into;
  update public.products set catalog_status = 'archived' where id = p_from;
  perform public.record_admin_action('product.merged', 'product', p_into, 'Merged ' || v_from || ' into ' || v_into);
end $$;
revoke all on function public.admin_merge_products(uuid, uuid) from public, anon;
grant execute on function public.admin_merge_products(uuid, uuid) to authenticated;

-- Undo right after adding: when the person deletes the product they just added and nobody else
-- has it, the catalogue product they created goes too, instead of staying behind unseen.
create or replace function public.forget_unused_added_product()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not old.added_directly or not old.new_product or old.product_id is null then return old; end if;
  if exists (select 1 from public.library_items li join public.product_variants v on v.id = li.catalog_variant_id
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
drop trigger if exists catalog_submissions_forget_added on public.catalog_submissions;
create trigger catalog_submissions_forget_added after delete on public.catalog_submissions
  for each row execute function public.forget_unused_added_product();
