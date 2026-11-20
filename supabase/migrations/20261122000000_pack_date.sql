-- Beauty Shelf — the expiry date printed on the pack (D50).
--
-- Some products print a date ("EXP 05/2028", an hourglass) instead of, or as well as, the
-- open-jar months. It is stored as the last day of that month. Best before is worked out in
-- the app as the earlier of this date and opened_on + lasts_months, so nothing goes stale.

alter table public.library_items
  add column if not exists pack_expires_on date;

alter table public.library_items drop constraint if exists library_items_pack_expires_on_range;
alter table public.library_items add constraint library_items_pack_expires_on_range
  check (pack_expires_on is null or pack_expires_on between date '2000-01-01' and date '2100-12-31');

-- Private like the opening date (D9); RLS already limits rows to their owner.
grant insert (pack_expires_on), update (pack_expires_on) on public.library_items to authenticated;
