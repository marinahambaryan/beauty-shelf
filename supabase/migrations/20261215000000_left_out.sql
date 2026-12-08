-- Beauty Shelf — products a search left out are kept, with why (D98).
--
-- Reading a shop's brand page drops links that aren't one product on a shelf (bundles, sets,
-- minis of a product it also has), duplicates, other brands' products and pages it couldn't
-- read. They are saved as 'left' with the reason, so the admin sees what was dropped and can
-- add one anyway.

alter table public.import_items drop constraint if exists import_items_status_check;
alter table public.import_items add constraint import_items_status_check
  check (status in ('open', 'added', 'held', 'skipped', 'left'));
