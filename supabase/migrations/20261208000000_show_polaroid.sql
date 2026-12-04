-- Beauty Shelf — cut-outs of shop photos (D85).
--
-- A shop's or a found photo is taken off its plain background and saved next to it in the
-- person's private folder ("….jpg" → "….cut.png"), so it stands on the glass like a catalogue
-- bottle. They can still choose to show it as a Polaroid instead.

alter table public.library_items
  add column if not exists show_polaroid boolean not null default false;

grant update (show_polaroid) on public.library_items to authenticated;
