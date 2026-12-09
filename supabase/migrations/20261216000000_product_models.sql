-- Beauty Shelf — 3D models of catalogue products (D99).
--
-- An admin makes a model from a product's cut-out front photo: its outline gives the shape at
-- real size, Sculta builds it, and the photo goes on the front. Each try is kept as a version;
-- the one in use is products.model_id, and products.model_url is its .glb in the public
-- product-models bucket ("product-models/<product>/<file>.glb"), which the app shows.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-models', 'product-models', true, 8388608, array['model/gltf-binary'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "product models: admins add" on storage.objects;
create policy "product models: admins add" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-models' and public.is_admin());
drop policy if exists "product models: admins delete" on storage.objects;
create policy "product models: admins delete" on storage.objects for delete to authenticated
  using (bucket_id = 'product-models' and public.is_admin());

create table if not exists public.product_models (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  version int not null,
  shape text not null check (shape in ('tube', 'round', 'flat')),
  path text not null check (path ~ '^product-models/[A-Za-z0-9._/-]+\.glb$'),
  width_mm numeric not null check (width_mm > 0),
  height_mm numeric not null check (height_mm > 0),
  thickness numeric not null,
  volume_ml numeric,
  holds boolean not null default false,
  bytes int not null,
  triangles int not null,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  unique (product_id, version)
);
create index if not exists product_models_product on public.product_models (product_id, version desc);

alter table public.product_models enable row level security;
drop policy if exists product_models_admins on public.product_models;
create policy product_models_admins on public.product_models for select to authenticated using (public.is_admin());

alter table public.products
  add column if not exists model_id uuid references public.product_models(id) on delete set null,
  add column if not exists model_url text check (model_url is null or model_url ~ '^product-models/[A-Za-z0-9._/-]+\.glb$');

-- Keeps a model the admin just made, as the product's next version.
create or replace function public.admin_add_product_model(
  p_product_id uuid, p_shape text, p_path text, p_width_mm numeric, p_height_mm numeric,
  p_thickness numeric, p_volume_ml numeric, p_holds boolean, p_bytes int, p_triangles int
)
returns public.product_models
language plpgsql security definer set search_path = public as $$
declare
  v public.product_models;
  v_name text;
begin
  perform public.assert_admin();
  select name into v_name from public.products where id = p_product_id for update;
  if v_name is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  if p_path !~ ('^product-models/' || p_product_id::text || '/[A-Za-z0-9._-]+\.glb$') then
    raise exception 'bad_path' using errcode = '22023';
  end if;
  insert into public.product_models (product_id, version, shape, path, width_mm, height_mm, thickness, volume_ml, holds, bytes, triangles)
  values (
    p_product_id,
    coalesce((select max(version) from public.product_models where product_id = p_product_id), 0) + 1,
    p_shape, p_path, p_width_mm, p_height_mm, p_thickness, p_volume_ml, p_holds, p_bytes, p_triangles
  )
  returning * into v;
  perform public.record_admin_action('product.updated', 'product', p_product_id,
    'Made 3D model version ' || v.version || ' of ' || v_name);
  return v;
end $$;
revoke all on function public.admin_add_product_model(uuid, text, text, numeric, numeric, numeric, numeric, boolean, int, int) from public, anon;
grant execute on function public.admin_add_product_model(uuid, text, text, numeric, numeric, numeric, numeric, boolean, int, int) to authenticated;

create or replace function public.admin_list_product_models(p_product_id uuid)
returns setof public.product_models
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query select * from public.product_models where product_id = p_product_id order by version desc;
end $$;
revoke all on function public.admin_list_product_models(uuid) from public, anon;
grant execute on function public.admin_list_product_models(uuid) to authenticated;

-- Shows a version in the app (p_model_id), or none (null).
create or replace function public.admin_use_product_model(p_product_id uuid, p_model_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_path text;
  v_version int;
  v_name text;
begin
  perform public.assert_admin();
  if p_model_id is not null then
    select path, version into v_path, v_version from public.product_models
     where id = p_model_id and product_id = p_product_id;
    if v_path is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  end if;
  update public.products set model_id = p_model_id, model_url = v_path where id = p_product_id
  returning name into v_name;
  if v_name is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  perform public.record_admin_action('product.updated', 'product', p_product_id,
    case when p_model_id is null then 'Stopped showing the 3D model of ' || v_name
         else 'Showing 3D model version ' || v_version || ' of ' || v_name end);
end $$;
revoke all on function public.admin_use_product_model(uuid, uuid) from public, anon;
grant execute on function public.admin_use_product_model(uuid, uuid) to authenticated;
