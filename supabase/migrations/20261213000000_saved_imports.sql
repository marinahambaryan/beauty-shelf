-- Beauty Shelf — "Add from the web" searches are saved (D94).
--
-- A brand search keeps what it found, each product's check (verdict, reasons, the photo it
-- chose and its cut-out), the admin's changes (name, category, photo, approve) and what became
-- of it (added, waiting in To publish, skipped). Reopening is instant; Search again adds new
-- products and keeps every decision. Admins only. Cut-outs wait in a private bucket.

create table if not exists public.import_batches (
  id uuid primary key default gen_random_uuid(),
  brand text not null check (length(btrim(brand)) between 1 and 120),
  words text not null default '' check (length(words) <= 120),
  site text,
  source_note text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  searched_at timestamptz not null default now()
);
create unique index if not exists import_batches_query on public.import_batches (lower(brand), lower(words));

create table if not exists public.import_items (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.import_batches (id) on delete cascade,
  key text not null,
  found jsonb not null,
  "check" jsonb,
  edits jsonb not null default '{}'::jsonb,
  status text not null default 'open' check (status in ('open', 'added', 'held', 'skipped')),
  product_id uuid references public.products (id) on delete set null,
  is_new boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_id, key)
);
create index if not exists import_items_batch on public.import_items (batch_id, status);

alter table public.import_batches enable row level security;
alter table public.import_items enable row level security;
drop policy if exists admins_only on public.import_batches;
create policy admins_only on public.import_batches for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists admins_only on public.import_items;
create policy admins_only on public.import_items for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.import_batches, public.import_items to authenticated;

-- The cut-outs made while checking, so Add can store them without cutting them out again.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('import-previews', 'import-previews', false, 2097152, array['image/webp'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "import previews: admins" on storage.objects;
create policy "import previews: admins" on storage.objects for all to authenticated
  using (bucket_id = 'import-previews' and public.is_admin())
  with check (bucket_id = 'import-previews' and public.is_admin());
