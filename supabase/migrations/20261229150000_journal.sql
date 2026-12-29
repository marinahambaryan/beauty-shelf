-- Beauty Shelf — the Journal (D130): what you used on a day, with photos and a note.
--
-- Private: every table is readable by its owner only, and photos live in a private bucket of
-- their own. Entries are written through the functions below, which keep the rules an entry has
-- to follow (a photo or a product at least, 10 photos at most, no coming days) in one place.
--
-- Left open for later: a video is a journal_media row of kind 'video', and a pin can point at a
-- journal_media row and a journal_products row, which both have an id of their own.

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The day and time on the person's phone. Kept as they were, wherever the phone goes later.
  day date not null,
  at_time time(0) not null,
  note text check (note is null or char_length(note) between 1 and 280),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists journal_entries_by_day on public.journal_entries (user_id, day desc, at_time desc);

create table if not exists public.journal_media (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null,
  user_id uuid not null,
  kind text not null default 'photo' check (kind in ('photo', 'video')),
  path text not null unique,
  width int check (width > 0),
  height int check (height > 0),
  duration_ms int,
  sort_order int not null,
  foreign key (entry_id, user_id) references public.journal_entries (id, user_id) on delete cascade,
  constraint journal_media_in_own_folder check (path like user_id::text || '/%'),
  constraint journal_media_duration check (
    (kind = 'photo' and duration_ms is null) or (kind = 'video' and duration_ms between 1 and 15000))
);
create index if not exists journal_media_entry on public.journal_media (entry_id, sort_order);

create table if not exists public.journal_products (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null,
  user_id uuid not null,
  -- Used up and archived products are still in the library, so they stay as they are. One removed
  -- from it leaves its name here, so the day still says what you used.
  library_item_id uuid references public.library_items (id) on delete set null,
  kept_brand text,
  kept_name text,
  kept_category public.product_category,
  sort_order int not null,
  foreign key (entry_id, user_id) references public.journal_entries (id, user_id) on delete cascade,
  unique (entry_id, library_item_id)
);
create index if not exists journal_products_item on public.journal_products (library_item_id);

-- Files of photos that were taken off or deleted. The app deletes them from storage and then
-- clears the line, so a lost connection in between can't leave a deleted photo behind.
create table if not exists public.journal_files_to_delete (
  path text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists journal_files_to_delete_user on public.journal_files_to_delete (user_id);

create or replace function public.journal_media_deleted()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Not while the whole account goes: delete-account empties the bucket itself.
  insert into public.journal_files_to_delete (path, user_id)
  select old.path, old.user_id from auth.users u where u.id = old.user_id
  on conflict (path) do nothing;
  return null;
end $$;
create or replace trigger journal_media_deleted after delete on public.journal_media
  for each row execute function public.journal_media_deleted();

create or replace function public.journal_keep_name()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.journal_products j
     set kept_brand = n.brand, kept_name = n.name, kept_category = n.category
    from (
      select coalesce(b.name, pp.brand_name) as brand, coalesce(p.name, pp.name) as name, coalesce(p.category, pp.category) as category
        from (select old.catalog_variant_id as variant_id, old.personal_product_id as personal_id) o
        left join public.personal_products pp on pp.id = o.personal_id
        left join public.product_variants v on v.id = coalesce(o.variant_id, pp.linked_variant_id)
        left join public.products p on p.id = v.product_id
        left join public.brands b on b.id = p.brand_id
    ) n
   where j.library_item_id = old.id;
  return old;
end $$;
create or replace trigger journal_keep_name before delete on public.library_items
  for each row execute function public.journal_keep_name();

-- Row level security: yours only. Writing goes through the functions; only the note is plain.
alter table public.journal_entries enable row level security;
alter table public.journal_media enable row level security;
alter table public.journal_products enable row level security;
alter table public.journal_files_to_delete enable row level security;
revoke all on public.journal_entries, public.journal_media, public.journal_products, public.journal_files_to_delete from anon, authenticated;
grant select, delete, update (note) on public.journal_entries to authenticated;
grant select on public.journal_media, public.journal_products to authenticated;
grant select, delete on public.journal_files_to_delete to authenticated;

drop policy if exists own_rows on public.journal_entries;
create policy own_rows on public.journal_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists own_rows on public.journal_media;
create policy own_rows on public.journal_media for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists own_rows on public.journal_products;
create policy own_rows on public.journal_products for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists own_rows on public.journal_files_to_delete;
create policy own_rows on public.journal_files_to_delete for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Yours, and held until the end of the change, so two phones can't both add the tenth photo.
create or replace function public.journal_entry_mine(p_entry_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user uuid;
begin
  select user_id into v_user from public.journal_entries where id = p_entry_id and user_id = auth.uid() for update;
  if v_user is null then raise exception 'journal_entry_gone' using errcode = 'P0002'; end if;
  return v_user;
end $$;

-- p_photos: [{"path": "<uid>/x.jpg", "width": 1200, "height": 1600}, …], in order, after those there are.
create or replace function public.journal_put_photos(p_entry_id uuid, p_user_id uuid, p_photos jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_last int;
begin
  select coalesce(max(sort_order), -1) into v_last from public.journal_media where entry_id = p_entry_id;
  insert into public.journal_media (entry_id, user_id, path, width, height, sort_order)
  select p_entry_id, p_user_id, x.photo ->> 'path', (x.photo ->> 'width')::int, (x.photo ->> 'height')::int, v_last + x.n::int
    from jsonb_array_elements(coalesce(p_photos, '[]'::jsonb)) with ordinality as x(photo, n);
  if (select count(*) from public.journal_media where entry_id = p_entry_id) > 10 then
    raise exception 'journal_too_many_photos' using errcode = 'P0001';
  end if;
end $$;

-- What was used, in that order. Products removed from the library since stay in the entry.
create or replace function public.journal_put_products(p_entry_id uuid, p_user_id uuid, p_library_item_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ids uuid[] := coalesce(p_library_item_ids, '{}');
begin
  if exists (select 1 from unnest(v_ids) i(id)
              where not exists (select 1 from public.library_items l where l.id = i.id and l.user_id = p_user_id)) then
    raise exception 'library item not found' using errcode = 'P0002';
  end if;
  if cardinality(v_ids) > 100 then raise exception 'too_many_products' using errcode = '22023'; end if;
  delete from public.journal_products
   where entry_id = p_entry_id and library_item_id is not null and not (library_item_id = any (v_ids));
  insert into public.journal_products (entry_id, user_id, library_item_id, sort_order)
  select p_entry_id, p_user_id, i.id, min(i.n)::int from unnest(v_ids) with ordinality i(id, n) group by i.id
  on conflict (entry_id, library_item_id) do update set sort_order = excluded.sort_order;
end $$;

create or replace function public.journal_not_empty(p_entry_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.journal_media where entry_id = p_entry_id)
     and not exists (select 1 from public.journal_products where entry_id = p_entry_id) then
    raise exception 'journal_entry_empty' using errcode = 'P0001';
  end if;
end $$;

create or replace function public.add_journal_entry(p_day date, p_time time, p_photos jsonb, p_library_item_ids uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  -- "Today" is the phone's: somewhere on Earth it can already be tomorrow (UTC+14).
  if p_day > ((now() at time zone 'utc') + interval '14 hours')::date then
    raise exception 'journal_future_day' using errcode = 'P0001';
  end if;
  insert into public.journal_entries (user_id, day, at_time) values (v_user, p_day, p_time) returning id into v_id;
  perform public.journal_put_photos(v_id, v_user, p_photos);
  perform public.journal_put_products(v_id, v_user, p_library_item_ids);
  perform public.journal_not_empty(v_id);
  return v_id;
end $$;

create or replace function public.set_journal_products(p_entry_id uuid, p_library_item_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := public.journal_entry_mine(p_entry_id);
begin
  perform public.journal_put_products(p_entry_id, v_user, p_library_item_ids);
  perform public.journal_not_empty(p_entry_id);
end $$;

create or replace function public.add_journal_photos(p_entry_id uuid, p_photos jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := public.journal_entry_mine(p_entry_id);
begin
  perform public.journal_put_photos(p_entry_id, v_user, p_photos);
end $$;

create or replace function public.remove_journal_photo(p_entry_id uuid, p_media_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform public.journal_entry_mine(p_entry_id);
  delete from public.journal_media where id = p_media_id and entry_id = p_entry_id;
  perform public.journal_not_empty(p_entry_id);
end $$;

-- "Make it one" (D84): the days the dropped one was used on go to the one that's kept.
create or replace function public.move_journal_product(p_from uuid, p_to uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.library_items where id in (p_from, p_to) and user_id = auth.uid()) <> 2 then
    raise exception 'library item not found' using errcode = 'P0002';
  end if;
  delete from public.journal_products a
   where a.library_item_id = p_from
     and exists (select 1 from public.journal_products b where b.entry_id = a.entry_id and b.library_item_id = p_to);
  update public.journal_products set library_item_id = p_to where library_item_id = p_from;
end $$;

revoke all on function public.journal_media_deleted() from public, anon, authenticated;
revoke all on function public.journal_keep_name() from public, anon, authenticated;
revoke all on function public.journal_entry_mine(uuid) from public, anon, authenticated;
revoke all on function public.journal_put_photos(uuid, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.journal_put_products(uuid, uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.journal_not_empty(uuid) from public, anon, authenticated;
revoke all on function public.add_journal_entry(date, time, jsonb, uuid[]) from public, anon;
revoke all on function public.set_journal_products(uuid, uuid[]) from public, anon;
revoke all on function public.add_journal_photos(uuid, jsonb) from public, anon;
revoke all on function public.remove_journal_photo(uuid, uuid) from public, anon;
revoke all on function public.move_journal_product(uuid, uuid) from public, anon;
grant execute on function public.add_journal_entry(date, time, jsonb, uuid[]) to authenticated;
grant execute on function public.set_journal_products(uuid, uuid[]) to authenticated;
grant execute on function public.add_journal_photos(uuid, jsonb) to authenticated;
grant execute on function public.remove_journal_photo(uuid, uuid) to authenticated;
grant execute on function public.move_journal_product(uuid, uuid) to authenticated;

-- Photos: a private bucket of their own, "<uid>/<random>.jpg", shown through short-lived signed links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('journal', 'journal', false, 5242880, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "journal: owner reads" on storage.objects;
create policy "journal: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'journal' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "journal: owner uploads" on storage.objects;
create policy "journal: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'journal' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "journal: owner deletes" on storage.objects;
create policy "journal: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'journal' and (storage.foldername(name))[1] = (select auth.uid())::text);
