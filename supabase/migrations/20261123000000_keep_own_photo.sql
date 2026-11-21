-- Beauty Shelf — keep your own photo after the catalogue gets one (D63).
--
-- A product you added yourself shows your photo as a Polaroid until it's approved for the
-- catalogue. Then the catalogue photo takes over, unless you choose to keep your Polaroid.

alter table public.library_items
  add column if not exists keep_own_photo boolean not null default false;

grant update (keep_own_photo) on public.library_items to authenticated;
