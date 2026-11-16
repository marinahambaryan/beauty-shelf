-- Beauty Shelf — catalogue products from an open source, with credit (DECISIONS.md D43).
--
-- Catalogue products imported from Open Beauty Facts keep where they came from and who took
-- the photo: its licence (CC BY-SA) asks for credit, and the product page shows it. Photos
-- the importer thinks are weak (small, wide or low) are flagged for an admin to replace.

alter table public.products
  add column if not exists source_url text
    check (source_url is null or (char_length(source_url) <= 2000 and source_url ~* '^https://')),
  add column if not exists image_credit text
    check (image_credit is null or char_length(image_credit) <= 200),
  add column if not exists image_needs_review boolean not null default false;
