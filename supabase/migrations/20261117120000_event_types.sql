-- Beauty Shelf — history event types used by the link-suggestion and sticker migrations.
--
-- Postgres can't use an enum value in the transaction that adds it, and each migration runs in
-- one transaction, so the values are added here, before the migrations that use them.

alter type public.product_event_type add value if not exists 'catalogued';
alter type public.product_event_type add value if not exists 'listed';
alter type public.product_event_type add value if not exists 'unlisted';
