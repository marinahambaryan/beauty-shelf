-- Beauty Shelf — development seed catalog.
-- Real, widely sold products, entered by hand as plain facts: brand, product name,
-- category and the shade or size names the brands themselves publish. Nothing here is
-- licensed data or scraped.
-- Images: only the five skincare products at the end have one. Those packshots were
-- supplied by the app's owner for local development (supabase/catalog-images); they are
-- the brands' photos, so a public release needs the brands' permission or a licensed
-- source (DECISIONS.md D11, D16). Everything else shows the neutral placeholder.
-- Descriptions say what a product is, never what it does for skin or hair.
-- The UUIDs are stable: the database tests refer to some of them.

insert into public.brands (id, name) values
  ('b0000000-0000-4000-8000-000000000001', 'Charlotte Tilbury'),
  ('b0000000-0000-4000-8000-000000000002', 'Rare Beauty'),
  ('b0000000-0000-4000-8000-000000000003', 'Estée Lauder'),
  ('b0000000-0000-4000-8000-000000000004', 'Maybelline New York'),
  ('b0000000-0000-4000-8000-000000000005', 'Anastasia Beverly Hills'),
  ('b0000000-0000-4000-8000-000000000006', 'CeraVe'),
  ('b0000000-0000-4000-8000-000000000007', 'Kiehl''s'),
  ('b0000000-0000-4000-8000-000000000008', 'La Roche-Posay'),
  ('b0000000-0000-4000-8000-000000000009', 'Caudalie'),
  ('b0000000-0000-4000-8000-000000000010', 'Byredo'),
  ('b0000000-0000-4000-8000-000000000011', 'Diptyque'),
  ('b0000000-0000-4000-8000-000000000012', 'Olaplex'),
  ('b0000000-0000-4000-8000-000000000013', 'Bumble and bumble'),
  ('b0000000-0000-4000-8000-000000000014', 'Aesop'),
  ('b0000000-0000-4000-8000-000000000015', 'Shu Uemura'),
  ('b0000000-0000-4000-8000-000000000016', 'Dr. Althea'),
  ('b0000000-0000-4000-8000-000000000017', 'Purito Seoul'),
  ('b0000000-0000-4000-8000-000000000018', 'Round Lab'),
  ('b0000000-0000-4000-8000-000000000019', 'Anua')
on conflict (id) do nothing;

insert into public.products (id, brand_id, name, category, description) values
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 'Matte Revolution Lipstick', 'makeup', 'Matte lipstick.'),
  ('a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'Soft Pinch Liquid Blush', 'makeup', 'Liquid blush.'),
  ('a0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000003', 'Double Wear Stay-in-Place Foundation', 'makeup', 'Liquid foundation.'),
  ('a0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000004', 'Lash Sensational Mascara', 'makeup', 'Mascara.'),
  ('a0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000005', 'Dipbrow Pomade', 'makeup', 'Brow pomade.'),
  ('a0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000006', 'Hydrating Facial Cleanser', 'skincare', 'Facial cleanser.'),
  ('a0000000-0000-4000-8000-000000000007', 'b0000000-0000-4000-8000-000000000007', 'Ultra Facial Cream', 'skincare', 'Face cream.'),
  ('a0000000-0000-4000-8000-000000000008', 'b0000000-0000-4000-8000-000000000008', 'Anthelios UVMune 400 Invisible Fluid SPF50+', 'skincare', 'Sunscreen fluid.'),
  ('a0000000-0000-4000-8000-000000000009', 'b0000000-0000-4000-8000-000000000009', 'Vinoperfect Radiance Serum', 'skincare', 'Face serum.'),
  ('a0000000-0000-4000-8000-000000000010', 'b0000000-0000-4000-8000-000000000010', 'Black Saffron Eau de Parfum', 'fragrance', 'Eau de parfum.'),
  ('a0000000-0000-4000-8000-000000000011', 'b0000000-0000-4000-8000-000000000011', 'Vetyverio Eau de Toilette', 'fragrance', 'Eau de toilette.'),
  ('a0000000-0000-4000-8000-000000000012', 'b0000000-0000-4000-8000-000000000012', 'No. 3 Hair Perfector', 'haircare', 'Pre-shampoo hair treatment.'),
  ('a0000000-0000-4000-8000-000000000013', 'b0000000-0000-4000-8000-000000000013', 'Surf Spray', 'haircare', 'Texturising hair spray.'),
  ('a0000000-0000-4000-8000-000000000014', 'b0000000-0000-4000-8000-000000000014', 'Resurrection Aromatique Hand Balm', 'body', 'Hand balm.'),
  ('a0000000-0000-4000-8000-000000000015', 'b0000000-0000-4000-8000-000000000015', 'Eyelash Curler', 'tools', 'Eyelash curler.')
on conflict (id) do nothing;

-- Products with a packshot. image_url is a path in the public catalog-images bucket.
insert into public.products (id, brand_id, name, category, description, image_url) values
  ('a0000000-0000-4000-8000-000000000016', 'b0000000-0000-4000-8000-000000000016', '345 Relief Cream', 'skincare', 'Face cream, 50 ml tube.', 'catalog-images/dr-althea-345-relief-cream.webp'),
  ('a0000000-0000-4000-8000-000000000017', 'b0000000-0000-4000-8000-000000000017', 'Mighty Bamboo Panthenol Cream', 'skincare', 'Face cream, 100 ml tube.', 'catalog-images/purito-mighty-bamboo-panthenol-cream.webp'),
  ('a0000000-0000-4000-8000-000000000018', 'b0000000-0000-4000-8000-000000000018', '1025 Dokdo Toner', 'skincare', 'Toner, 200 ml bottle.', 'catalog-images/round-lab-1025-dokdo-toner.webp'),
  ('a0000000-0000-4000-8000-000000000019', 'b0000000-0000-4000-8000-000000000018', '1025 Dokdo Cleanser', 'skincare', 'Foaming facial cleanser, 150 ml tube.', 'catalog-images/round-lab-1025-dokdo-cleanser.webp'),
  ('a0000000-0000-4000-8000-000000000020', 'b0000000-0000-4000-8000-000000000019', 'Azelaic Acid 10 Hyaluron Redness Soothing Serum', 'skincare', 'Face serum, 30 ml dropper bottle.', 'catalog-images/anua-azelaic-acid-10-hyaluron-serum.webp')
on conflict (id) do update set image_url = excluded.image_url;

-- Their single (default) variants get stable ids so scripts and tests can refer to them.
insert into public.product_variants (id, product_id, is_default) values
  ('c0000000-0000-4000-8000-000000001601', 'a0000000-0000-4000-8000-000000000016', true),
  ('c0000000-0000-4000-8000-000000001701', 'a0000000-0000-4000-8000-000000000017', true),
  ('c0000000-0000-4000-8000-000000001801', 'a0000000-0000-4000-8000-000000000018', true),
  ('c0000000-0000-4000-8000-000000001901', 'a0000000-0000-4000-8000-000000000019', true),
  ('c0000000-0000-4000-8000-000000002001', 'a0000000-0000-4000-8000-000000000020', true)
on conflict (id) do nothing;

-- Shaded / sized products get named variants (shade and size names as the brands publish them).
insert into public.product_variants (id, product_id, label, shade_name, size_label, sort_order) values
  ('c0000000-0000-4000-8000-000000000101', 'a0000000-0000-4000-8000-000000000001', 'Pillow Talk', 'Pillow Talk', null, 1),
  ('c0000000-0000-4000-8000-000000000102', 'a0000000-0000-4000-8000-000000000001', 'Walk of No Shame', 'Walk of No Shame', null, 2),
  ('c0000000-0000-4000-8000-000000000103', 'a0000000-0000-4000-8000-000000000001', 'The Queen', 'The Queen', null, 3),
  ('c0000000-0000-4000-8000-000000000201', 'a0000000-0000-4000-8000-000000000002', 'Joy', 'Joy', null, 1),
  ('c0000000-0000-4000-8000-000000000202', 'a0000000-0000-4000-8000-000000000002', 'Hope', 'Hope', null, 2),
  ('c0000000-0000-4000-8000-000000000301', 'a0000000-0000-4000-8000-000000000003', '1C1 Cool Bone', '1C1 Cool Bone', null, 1),
  ('c0000000-0000-4000-8000-000000000302', 'a0000000-0000-4000-8000-000000000003', '1W2 Sand', '1W2 Sand', null, 2),
  ('c0000000-0000-4000-8000-000000000303', 'a0000000-0000-4000-8000-000000000003', '4N1 Shell Beige', '4N1 Shell Beige', null, 3),
  ('c0000000-0000-4000-8000-000000000501', 'a0000000-0000-4000-8000-000000000005', 'Taupe', 'Taupe', null, 1),
  ('c0000000-0000-4000-8000-000000000502', 'a0000000-0000-4000-8000-000000000005', 'Dark Brown', 'Dark Brown', null, 2),
  ('c0000000-0000-4000-8000-000000001001', 'a0000000-0000-4000-8000-000000000010', '50 ml', null, '50 ml', 1),
  ('c0000000-0000-4000-8000-000000001002', 'a0000000-0000-4000-8000-000000000010', '100 ml', null, '100 ml', 2)
on conflict (id) do nothing;

-- Products without real variants get one default variant (DECISIONS.md D2).
insert into public.product_variants (product_id, is_default)
select p.id, true from public.products p
where not exists (select 1 from public.product_variants v where v.product_id = p.id)
on conflict do nothing;

-- Real catalogue, exported from the hosted project (D43). Data and photos come from
-- Open Beauty Facts (CC BY-SA, credited on each product). The photos stay in the hosted
-- storage bucket, so locally they load from there. Same ids as hosted, so a product added
-- on one stack matches the other. Brands that already exist above are reused.
insert into public.brands (name) values
  ('Avène'),
  ('Bioderma'),
  ('Bourjois'),
  ('CeraVe'),
  ('Dove'),
  ('Essence'),
  ('Eucerin'),
  ('Garnier'),
  ('Head & Shoulders'),
  ('La Roche-Posay'),
  ('L’Oréal Paris'),
  ('Maybelline New York'),
  ('NYX Professional Makeup'),
  ('Neutrogena'),
  ('Nivea'),
  ('Nuxe'),
  ('Pantene'),
  ('Rimmel'),
  ('The Ordinary'),
  ('Vichy'),
  ('Weleda'),
  ('Yves Rocher')
on conflict do nothing;

insert into public.products (id, brand_id, name, category, image_url, source_url, image_credit, image_needs_review) values
  ('7cc97117-60d4-41a5-961f-68233df7e724', (select id from public.brands where normalized_name = lower(btrim('Avène'))), 'Cicalfate+ Repairing Cream', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3282770204667.jpg', 'https://world.openbeautyfacts.org/product/3282770204667', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('b34fbac2-176a-40e9-a512-d3a3dcd02afd', (select id from public.brands where normalized_name = lower(btrim('Avène'))), 'Cleanance Cleansing Gel', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3282770139204.jpg', 'https://world.openbeautyfacts.org/product/3282770139204', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('08a4692f-245d-4d89-8777-ec632825943e', (select id from public.brands where normalized_name = lower(btrim('Avène'))), 'Cold Cream Concentrated Hand Cream', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3282770072815.jpg', 'https://world.openbeautyfacts.org/product/3282770072815', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('c7449547-cd30-482f-9643-03d5509370f3', (select id from public.brands where normalized_name = lower(btrim('Avène'))), 'Tolérance Control Cream', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3282770138801.jpg', 'https://world.openbeautyfacts.org/product/3282770138801', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('33f53f0e-c8a4-4157-9624-2a34e2d36a9c', (select id from public.brands where normalized_name = lower(btrim('Bioderma'))), 'Atoderm Cream', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3701129804308.jpg', 'https://world.openbeautyfacts.org/product/3701129804308', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('f225363f-4822-4a26-a1a2-491a2ed789a9', (select id from public.brands where normalized_name = lower(btrim('Bioderma'))), 'Photoderm Spot-Age SPF 50+', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3701129803738.jpg', 'https://world.openbeautyfacts.org/product/3701129803738', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('89f26a6d-bb07-4355-a476-59517ad0b6a5', (select id from public.brands where normalized_name = lower(btrim('Bioderma'))), 'Sébium Foaming Gel', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3401578653709.jpg', 'https://world.openbeautyfacts.org/product/3401578653709', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('b44a5530-4f36-4ccd-87b1-b6b19f121ae1', (select id from public.brands where normalized_name = lower(btrim('Bourjois'))), 'Brow Précision Pencil', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3052503810393.jpg', 'https://world.openbeautyfacts.org/product/3052503810393', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('9d0c69d6-da18-4586-834d-55bef781f94f', (select id from public.brands where normalized_name = lower(btrim('Bourjois'))), 'Volume Reveal Mascara', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3614223714490.jpg', 'https://world.openbeautyfacts.org/product/3614223714490', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('4d0ff1b8-ef6d-42c8-abaf-2d94eae2650a', (select id from public.brands where normalized_name = lower(btrim('CeraVe'))), 'Moisturising Cream', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3606000551954.jpg', 'https://world.openbeautyfacts.org/product/3606000551954', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('30feb1fc-cb1a-4623-b222-96d1bfb2e0a2', (select id from public.brands where normalized_name = lower(btrim('CeraVe'))), 'Resurfacing Retinol Serum', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3337875829007.jpg', 'https://world.openbeautyfacts.org/product/3337875829007', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('e6bdf1a4-cb39-40c4-85f8-9de0f5ba8d39', (select id from public.brands where normalized_name = lower(btrim('CeraVe'))), 'SA Smoothing Cleanser', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3337875684118.jpg', 'https://world.openbeautyfacts.org/product/3337875684118', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('e4700604-7aa9-439a-a714-1c9ed86d50b2', (select id from public.brands where normalized_name = lower(btrim('CeraVe'))), 'SA Smoothing Cream', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3337875684095.jpg', 'https://world.openbeautyfacts.org/product/3337875684095', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('52a3d758-8d46-40bd-bee1-f094819154ee', (select id from public.brands where normalized_name = lower(btrim('Dove'))), 'Original Anti-Perspirant', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-8717163997345.jpg', 'https://world.openbeautyfacts.org/product/8717163997345', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('500e5850-c5c1-4b4c-889c-608c02e3ef4e', (select id from public.brands where normalized_name = lower(btrim('Dove'))), 'Refreshing Beauty Cream Bar', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-8712561538077.jpg', 'https://world.openbeautyfacts.org/product/8712561538077', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('fa21abf9-801c-44b3-b8e9-fe845dcef619', (select id from public.brands where normalized_name = lower(btrim('Essence'))), 'Extreme Shine Lip Gloss', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-4059729302908.jpg', 'https://world.openbeautyfacts.org/product/4059729302908', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('0569978d-b093-4dda-963b-217150d122e9', (select id from public.brands where normalized_name = lower(btrim('Essence'))), 'Juicy Bomb Shiny Lipgloss', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-4059729395177.jpg', 'https://world.openbeautyfacts.org/product/4059729395177', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('053dc75c-bf00-4d93-a807-da32980e4193', (select id from public.brands where normalized_name = lower(btrim('Essence'))), 'Lash Princess Curl & Volume Mascara', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-4059729327024.jpg', 'https://world.openbeautyfacts.org/product/4059729327024', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('f8f87091-f2f5-4440-8589-1ff16999a4d7', (select id from public.brands where normalized_name = lower(btrim('Essence'))), 'Lash Princess False Lash Effect Mascara', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-4059729207241.jpg', 'https://world.openbeautyfacts.org/product/4059729207241', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('097d85dd-96ec-4607-ad10-d8b1778727f2', (select id from public.brands where normalized_name = lower(btrim('Eucerin'))), 'Anti-Pigment Serum', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-4005800210617.jpg', 'https://world.openbeautyfacts.org/product/4005800210617', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('1b77799f-7869-42dd-a10a-268f80281d99', (select id from public.brands where normalized_name = lower(btrim('Eucerin'))), 'Hyaluron-Filler Day Cream', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-4005900386397.jpg', 'https://world.openbeautyfacts.org/product/4005900386397', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('85d362f9-8efc-45ac-9998-171f3a2f1656', (select id from public.brands where normalized_name = lower(btrim('Eucerin'))), 'pH5 Hand Cream', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-4005800631542.jpg', 'https://world.openbeautyfacts.org/product/4005800631542', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('42e0ff0f-22ea-4ca5-99f8-8783cc4ce0de', (select id from public.brands where normalized_name = lower(btrim('Garnier'))), 'Ambre Solaire Sensitive Expert+ SPF 50+', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3600542520454.jpg', 'https://world.openbeautyfacts.org/product/3600542520454', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('38767b2e-f13e-4c2a-b43e-be051b528332', (select id from public.brands where normalized_name = lower(btrim('Head & Shoulders'))), 'Charcoal Detox Shampoo', 'haircare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-8001841054988.jpg', 'https://world.openbeautyfacts.org/product/8001841054988', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('910a6f56-9989-4789-9f6a-f4e9cc22d4b6', (select id from public.brands where normalized_name = lower(btrim('Head & Shoulders'))), 'Citrus Fresh Shampoo', 'haircare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-5011321336032.jpg', 'https://world.openbeautyfacts.org/product/5011321336032', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('83f060a6-2eed-4a42-9229-e1500c0fa4a8', (select id from public.brands where normalized_name = lower(btrim('Head & Shoulders'))), 'Classic Clean Shampoo', 'haircare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-14100765.jpg', 'https://world.openbeautyfacts.org/product/14100765', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('7e56a4ef-b03c-47f4-82f9-e5a0e8f0966a', (select id from public.brands where normalized_name = lower(btrim('L’Oréal Paris'))), 'Elvive Extraordinary Oil', 'haircare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3600522410874.jpg', 'https://world.openbeautyfacts.org/product/3600522410874', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('cd22c0b1-9cda-4208-9e82-63525f952393', (select id from public.brands where normalized_name = lower(btrim('L’Oréal Paris'))), 'Elvive Hyaluron Pure Shampoo', 'haircare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3600524137502.jpg', 'https://world.openbeautyfacts.org/product/3600524137502', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('e6ae2d4d-4007-4710-8315-36de286c3b36', (select id from public.brands where normalized_name = lower(btrim('L’Oréal Paris'))), 'Elvive Total Repair 5 Shampoo', 'haircare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3600524138851.jpg', 'https://world.openbeautyfacts.org/product/3600524138851', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('c9cdf7ef-92ef-486c-9abe-5f789e56faaa', (select id from public.brands where normalized_name = lower(btrim('La Roche-Posay'))), 'Cicaplast Baume B5+', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3337875816847.jpg', 'https://world.openbeautyfacts.org/product/3337875816847', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('c3dc5df6-7012-441c-b5a5-04b1497a1992', (select id from public.brands where normalized_name = lower(btrim('La Roche-Posay'))), 'Effaclar Duo+', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3337875863377.jpg', 'https://world.openbeautyfacts.org/product/3337875863377', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('63c9a18f-46f7-4a08-a195-41dec7656776', (select id from public.brands where normalized_name = lower(btrim('La Roche-Posay'))), 'Lipikar Baume AP+M', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3337875696548.jpg', 'https://world.openbeautyfacts.org/product/3337875696548', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('06e02c32-e947-4332-9a50-82d237f83dc8', (select id from public.brands where normalized_name = lower(btrim('Maybelline New York'))), 'Fit Me Matte + Poreless Foundation', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3600531324483.jpg', 'https://world.openbeautyfacts.org/product/3600531324483', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('a8f3f8ae-8643-4f7c-a45a-c43a455be215', (select id from public.brands where normalized_name = lower(btrim('Maybelline New York'))), 'Lasting Drama Gel Eyeliner', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3600530588039.jpg', 'https://world.openbeautyfacts.org/product/3600530588039', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('054868e6-3573-45ff-9ba8-5f73dcdc2009', (select id from public.brands where normalized_name = lower(btrim('Neutrogena'))), 'Hydro Boost Water Gel', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3574661287201.jpg', 'https://world.openbeautyfacts.org/product/3574661287201', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('b7f8211e-8c09-41dd-8d01-be8617d1240c', (select id from public.brands where normalized_name = lower(btrim('Neutrogena'))), 'Norwegian Formula Concentrated Hand Cream', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-4012273123009.jpg', 'https://world.openbeautyfacts.org/product/4012273123009', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('06ecea5b-b7cb-4b77-b2f8-90db2cb8c279', (select id from public.brands where normalized_name = lower(btrim('Neutrogena'))), 'Norwegian Formula Lip Care Stick', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3574660085563.jpg', 'https://world.openbeautyfacts.org/product/3574660085563', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('d30129ac-c11d-41d6-b599-1234e53a9ea3', (select id from public.brands where normalized_name = lower(btrim('Nivea'))), 'Black & White Invisible Deodorant', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-4005900035745.jpg', 'https://world.openbeautyfacts.org/product/4005900035745', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('97002f31-e0d6-4797-b334-910a5eb184d4', (select id from public.brands where normalized_name = lower(btrim('Nivea'))), 'Creme', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-4005808801053.jpg', 'https://world.openbeautyfacts.org/product/4005808801053', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('f1822dd9-827f-4f3d-8bd8-21137757e62f', (select id from public.brands where normalized_name = lower(btrim('Nuxe'))), 'Huile Prodigieuse', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3264680023989.jpg', 'https://world.openbeautyfacts.org/product/3264680023989', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('e5c4a8a0-c8e2-4174-8f5c-77e217780acd', (select id from public.brands where normalized_name = lower(btrim('Nuxe'))), 'Sun Melting Lotion SPF 50+', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3264680028878.jpg', 'https://world.openbeautyfacts.org/product/3264680028878', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('cc8ae463-b24b-475d-a8df-be4762b9b2e1', (select id from public.brands where normalized_name = lower(btrim('NYX Professional Makeup'))), 'Bare With Me Concealer Serum', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-0800897129781.jpg', 'https://world.openbeautyfacts.org/product/0800897129781', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('4d45ad47-4b3a-4643-a4f1-353537b172c2', (select id from public.brands where normalized_name = lower(btrim('NYX Professional Makeup'))), 'Can’t Stop Won’t Stop Full Coverage Foundation', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-0800897157210.jpg', 'https://world.openbeautyfacts.org/product/0800897157210', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('ff107670-c6de-4166-8dba-7e0bbadc05d6', (select id from public.brands where normalized_name = lower(btrim('NYX Professional Makeup'))), 'Epic Wear Waterproof Liquid Liner', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-0800897197148.jpg', 'https://world.openbeautyfacts.org/product/0800897197148', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('f4f48650-a3c6-4032-977e-02b19e9d5e29', (select id from public.brands where normalized_name = lower(btrim('NYX Professional Makeup'))), 'Radiant Finish Setting Spray', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-0800897198046.jpg', 'https://world.openbeautyfacts.org/product/0800897198046', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('c3f5a832-2d9c-4445-bfa8-ef9bfed0ab93', (select id from public.brands where normalized_name = lower(btrim('Pantene'))), 'Pro-V Oil Replacement', 'haircare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-8001090151780.jpg', 'https://world.openbeautyfacts.org/product/8001090151780', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('a9bd797b-cddd-4882-91c5-58f5b5e1e27b', (select id from public.brands where normalized_name = lower(btrim('Rimmel'))), 'Kind & Free Concealer', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3616302989669.jpg', 'https://world.openbeautyfacts.org/product/3616302989669', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('3cf4cb80-ad2c-4d9c-a859-b1a87f5421b4', (select id from public.brands where normalized_name = lower(btrim('Rimmel'))), 'Match Perfection Foundation', 'makeup', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3614220954011.jpg', 'https://world.openbeautyfacts.org/product/3614220954011', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('b9a1a558-2cdf-4679-881a-17116bac9b24', (select id from public.brands where normalized_name = lower(btrim('The Ordinary'))), 'Caffeine Solution 5% + EGCG', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-0769915190670.jpg', 'https://world.openbeautyfacts.org/product/0769915190670', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('cc8fcdfb-b71d-49a5-b8a9-1ba7e307bca4', (select id from public.brands where normalized_name = lower(btrim('The Ordinary'))), 'Lactic Acid 10% + HA', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-0769915190373.jpg', 'https://world.openbeautyfacts.org/product/0769915190373', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('7afde0c2-d954-4994-99ab-b5d2be73dd29', (select id from public.brands where normalized_name = lower(btrim('The Ordinary'))), 'Squalane Cleanser', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-0769915194791.jpg', 'https://world.openbeautyfacts.org/product/0769915194791', 'Photo: Open Beauty Facts contributors · CC BY-SA', true),
  ('d430a35f-a01d-4ca9-af92-1bbfe06bbd94', (select id from public.brands where normalized_name = lower(btrim('Vichy'))), 'Liftactiv Collagen Specialist', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3337875607254.jpg', 'https://world.openbeautyfacts.org/product/3337875607254', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('559b5be5-c1cf-45e3-b42c-78c693872be1', (select id from public.brands where normalized_name = lower(btrim('Vichy'))), 'Minéral 89', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3337875543248.jpg', 'https://world.openbeautyfacts.org/product/3337875543248', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('249ed10a-aba5-43b9-b0f4-d021fef61ce4', (select id from public.brands where normalized_name = lower(btrim('Vichy'))), 'Mineral Deodorant Roll-On', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3337875553278.jpg', 'https://world.openbeautyfacts.org/product/3337875553278', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('1b03bdfc-0b10-4a8f-bdaf-1dc08487dbfe', (select id from public.brands where normalized_name = lower(btrim('Weleda'))), 'Active Fresh 3-in-1 Shower Gel', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-7611916153600.jpg', 'https://world.openbeautyfacts.org/product/7611916153600', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('5236549b-9a8a-4015-bebd-c82f495adcaa', (select id from public.brands where normalized_name = lower(btrim('Weleda'))), 'Arnica Massage Oil', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3596206176757.jpg', 'https://world.openbeautyfacts.org/product/3596206176757', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('77d43f5b-9371-4243-b38a-29d3c17afaf7', (select id from public.brands where normalized_name = lower(btrim('Weleda'))), 'Skin Food Light', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3596200077555.jpg', 'https://world.openbeautyfacts.org/product/3596200077555', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('daf9fd2a-3112-40cf-b8ad-8187f82bc5d0', (select id from public.brands where normalized_name = lower(btrim('Yves Rocher'))), 'Monoï Gentle Hair & Body Wash', 'body', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3660005089072.jpg', 'https://world.openbeautyfacts.org/product/3660005089072', 'Photo: Open Beauty Facts contributors · CC BY-SA', false),
  ('64ed6cfb-eafa-4189-b69d-c40608d9f237', (select id from public.brands where normalized_name = lower(btrim('Yves Rocher'))), 'Nourishing Lip Balm', 'skincare', 'https://ixxctowknxratiuwtcuu.supabase.co/storage/v1/object/public/catalog-images/obf-3660005432212.jpg', 'https://world.openbeautyfacts.org/product/3660005432212', 'Photo: Open Beauty Facts contributors · CC BY-SA', false)
on conflict do nothing;

insert into public.product_variants (id, product_id, label, shade_name, size_label, barcode, is_default, sort_order) values
  ('9bad8568-8e5a-41e8-ad51-751a9755843b', '7cc97117-60d4-41a5-961f-68233df7e724', '40 ml', NULL, '40 ml', '3282770204667', true, 0),
  ('dfdde11d-bed6-4be2-bbb6-e5300f157cc0', 'b34fbac2-176a-40e9-a512-d3a3dcd02afd', '200 ml', NULL, '200 ml', '3282770139204', true, 0),
  ('6d7d415a-36cc-47e7-adfe-de0f9b3bd3b5', '08a4692f-245d-4d89-8777-ec632825943e', '50 ml', NULL, '50 ml', '3282770072815', true, 0),
  ('35b9f8d9-399e-4b82-917a-8216a80c8a44', 'c7449547-cd30-482f-9643-03d5509370f3', '40 ml', NULL, '40 ml', '3282770138801', true, 0),
  ('dbd84a1e-f24c-484a-87f9-54e946b13a64', '33f53f0e-c8a4-4157-9624-2a34e2d36a9c', '500 ml', NULL, '500 ml', '3701129804308', true, 0),
  ('2ff9c62b-b845-4c54-b793-9105c9ecb2a8', 'f225363f-4822-4a26-a1a2-491a2ed789a9', '40 ml', NULL, '40 ml', '3701129803738', true, 0),
  ('4f7bd90e-07de-4371-849c-20448fc6cfd6', '89f26a6d-bb07-4355-a476-59517ad0b6a5', '200 ml', NULL, '200 ml', '3401578653709', true, 0),
  ('274cfc79-2767-4304-aee7-ecbcd83c5d46', 'b44a5530-4f36-4ccd-87b1-b6b19f121ae1', '03 Châtain', '03 Châtain', NULL, '3052503810393', true, 0),
  ('003e89e2-f9fd-474a-acb0-b8361a17640b', '9d0c69d6-da18-4586-834d-55bef781f94f', NULL, NULL, NULL, '3614223714490', true, 0),
  ('905f8506-0288-465d-8a9d-22e96abaa0c9', '4d0ff1b8-ef6d-42c8-abaf-2d94eae2650a', NULL, NULL, NULL, '3606000551954', true, 0),
  ('481fc07d-ae98-4d00-80c1-651a4f5c4cb0', '30feb1fc-cb1a-4623-b222-96d1bfb2e0a2', '30 ml', NULL, '30 ml', '3337875829007', true, 0),
  ('772b67f7-7671-42bc-aa4b-d88c266b134e', 'e6bdf1a4-cb39-40c4-85f8-9de0f5ba8d39', NULL, NULL, NULL, '3337875684118', true, 0),
  ('1d42f3bc-dcb3-4bd8-8a18-930ab5fad6f0', 'e4700604-7aa9-439a-a714-1c9ed86d50b2', NULL, NULL, NULL, '3337875684095', true, 0),
  ('06fd1c6c-c9f9-454e-b28e-a50d2a6e7aa9', '52a3d758-8d46-40bd-bee1-f094819154ee', NULL, NULL, NULL, '8717163997345', true, 0),
  ('9180183e-c871-4eb1-a6e2-997562794a4d', '500e5850-c5c1-4b4c-889c-608c02e3ef4e', '90 g', NULL, '90 g', '8712561538077', true, 0),
  ('b6a43fd2-a92a-4cca-8f73-cd55c2428e02', 'fa21abf9-801c-44b3-b8e9-fe845dcef619', '102', '102', NULL, '4059729302908', true, 0),
  ('9b06396b-91d7-41ba-bc1e-7a768d1b2855', '0569978d-b093-4dda-963b-217150d122e9', '104', '104', NULL, '4059729395177', true, 0),
  ('7fc3ca1d-c6d4-4b43-85e1-450b05a339eb', '053dc75c-bf00-4d93-a807-da32980e4193', NULL, NULL, NULL, '4059729327024', true, 0),
  ('770dc2be-ebb2-4950-bd6d-166c9deea6a9', 'f8f87091-f2f5-4440-8589-1ff16999a4d7', 'Black', 'Black', NULL, '4059729207241', true, 0),
  ('e5292ef6-f085-44ce-ad6d-b09bd199c7a7', '097d85dd-96ec-4607-ad10-d8b1778727f2', '30 ml', NULL, '30 ml', '4005800210617', true, 0),
  ('14805641-0e6e-4204-8a69-fff1e2735144', '1b77799f-7869-42dd-a10a-268f80281d99', '50 ml', NULL, '50 ml', '4005900386397', true, 0),
  ('28f3ae70-dbfc-49a7-ac37-7fd0352ed5dd', '85d362f9-8efc-45ac-9998-171f3a2f1656', '75 ml', NULL, '75 ml', '4005800631542', true, 0),
  ('337cbd10-0ad3-4c4d-92b6-d138da77abc7', '42e0ff0f-22ea-4ca5-99f8-8783cc4ce0de', '150 ml', NULL, '150 ml', '3600542520454', true, 0),
  ('6a845c24-8c40-4eaa-a345-31173839cd5f', '38767b2e-f13e-4c2a-b43e-be051b528332', NULL, NULL, NULL, '8001841054988', true, 0),
  ('fa585269-2463-416e-afbf-3920509f830b', '910a6f56-9989-4789-9f6a-f4e9cc22d4b6', '400 ml', NULL, '400 ml', '5011321336032', true, 0),
  ('a524ce84-33bf-44a3-8bb0-fcdd699f9d8c', '83f060a6-2eed-4a42-9229-e1500c0fa4a8', '250 ml', NULL, '250 ml', '14100765', true, 0),
  ('47eefbeb-13fd-4bd6-aee7-43d7421b1476', '7e56a4ef-b03c-47f4-82f9-e5a0e8f0966a', '100 ml', NULL, '100 ml', '3600522410874', true, 0),
  ('d2abd472-352f-47c0-baee-cb8460881bcd', 'cd22c0b1-9cda-4208-9e82-63525f952393', NULL, NULL, NULL, '3600524137502', true, 0),
  ('dbb2df8b-c054-4bd9-b739-b002dff54b23', 'e6ae2d4d-4007-4710-8315-36de286c3b36', '300 ml', NULL, '300 ml', '3600524138851', true, 0),
  ('e3835549-6417-491e-aa33-9a73a3d0d89e', 'c9cdf7ef-92ef-486c-9abe-5f789e56faaa', '100 ml', NULL, '100 ml', '3337875816847', true, 0),
  ('6a2c63f0-bf84-4304-8bf1-4cb594867e60', 'c3dc5df6-7012-441c-b5a5-04b1497a1992', '40 ml', NULL, '40 ml', '3337875863377', true, 0),
  ('2c1291ea-323f-4732-a51f-6f3c02fa05e6', '63c9a18f-46f7-4a08-a195-41dec7656776', '400 ml', NULL, '400 ml', '3337875696548', true, 0),
  ('f5d37c41-e21c-46c4-a8d8-d7ab88521b65', '06e02c32-e947-4332-9a50-82d237f83dc8', '105 Natural Ivory', '105 Natural Ivory', NULL, '3600531324483', true, 0),
  ('417cd56d-c846-46ee-a603-9aa669c82a0c', 'a8f3f8ae-8643-4f7c-a45a-c43a455be215', 'Noir', 'Noir', NULL, '3600530588039', true, 0),
  ('dc41792e-70c8-497a-ae45-e0222efc0a55', '054868e6-3573-45ff-9ba8-5f73dcdc2009', '50 ml', NULL, '50 ml', '3574661287201', true, 0),
  ('85984e7c-d026-4683-a229-287fbe8b66ff', 'b7f8211e-8c09-41dd-8d01-be8617d1240c', '50 ml', NULL, '50 ml', '4012273123009', true, 0),
  ('dfe3675c-7ec9-4a0d-abe8-b370d7e6d6d8', '06ecea5b-b7cb-4b77-b2f8-90db2cb8c279', NULL, NULL, NULL, '3574660085563', true, 0),
  ('40953e5a-f249-4277-b35b-8b708658c8d3', 'd30129ac-c11d-41d6-b599-1234e53a9ea3', '200 ml', NULL, '200 ml', '4005900035745', true, 0),
  ('857196b6-a29e-4e7e-9c3e-fb200b7fecb3', '97002f31-e0d6-4797-b334-910a5eb184d4', '250 ml', NULL, '250 ml', '4005808801053', true, 0),
  ('3e96738f-74c6-41a7-bd0f-bd6005be5131', 'f1822dd9-827f-4f3d-8bd8-21137757e62f', '50 ml', NULL, '50 ml', '3264680023989', true, 0),
  ('b25a4ca3-904e-4691-b472-d85532d045dc', 'e5c4a8a0-c8e2-4174-8f5c-77e217780acd', '150 ml', NULL, '150 ml', '3264680028878', true, 0),
  ('4d806eac-f178-43c2-ab1d-80ec29f9ad81', 'cc8ae463-b24b-475d-a8df-be4762b9b2e1', '03 Vanilla', '03 Vanilla', NULL, '0800897129781', true, 0),
  ('0603c1d5-99c5-4018-af1d-8c366a5e1336', '4d45ad47-4b3a-4643-a4f1-353537b172c2', NULL, NULL, NULL, '0800897157210', true, 0),
  ('e6249e78-377d-4c0f-926b-1a4cf72bb842', 'ff107670-c6de-4166-8dba-7e0bbadc05d6', '01 Black', '01 Black', NULL, '0800897197148', true, 0),
  ('91a78625-f6bd-48a1-8309-4f44c350af53', 'f4f48650-a3c6-4032-977e-02b19e9d5e29', '50 ml', NULL, '50 ml', '0800897198046', true, 0),
  ('bfac4ba4-c184-44b7-be6d-02b7db633b72', 'c3f5a832-2d9c-4445-bfa8-ef9bfed0ab93', '275 ml', NULL, '275 ml', '8001090151780', true, 0),
  ('caf586eb-5631-4be6-85d3-a6c2d4943a1e', 'a9bd797b-cddd-4882-91c5-58f5b5e1e27b', NULL, NULL, NULL, '3616302989669', true, 0),
  ('f54165a4-15af-46e9-801e-7f140b822aa8', '3cf4cb80-ad2c-4d9c-a859-b1a87f5421b4', NULL, NULL, NULL, '3614220954011', true, 0),
  ('394c329c-7b94-45f0-9b45-d0bc25dbe8a8', 'b9a1a558-2cdf-4679-881a-17116bac9b24', '30 ml', NULL, '30 ml', '0769915190670', true, 0),
  ('c05510b9-69cb-4508-9223-cfe224310bac', 'cc8fcdfb-b71d-49a5-b8a9-1ba7e307bca4', '30 ml', NULL, '30 ml', '0769915190373', true, 0),
  ('d4796967-2474-4595-b3b4-7bdb20ae18d9', '7afde0c2-d954-4994-99ab-b5d2be73dd29', NULL, NULL, NULL, '0769915194791', true, 0),
  ('dfd80e78-d06c-4093-acdb-936cbbdb41bf', 'd430a35f-a01d-4ca9-af92-1bbfe06bbd94', NULL, NULL, NULL, '3337875607254', true, 0),
  ('797c2bc2-5feb-4425-b978-ab109b1bbbd6', '559b5be5-c1cf-45e3-b42c-78c693872be1', '50 ml', NULL, '50 ml', '3337875543248', true, 0),
  ('8fcbf726-bcb6-424e-b65e-4f9829c4c8d2', '249ed10a-aba5-43b9-b0f4-d021fef61ce4', '50 ml', NULL, '50 ml', '3337875553278', true, 0),
  ('ebe95786-a21f-4f1e-850c-c9b30da3f736', '1b03bdfc-0b10-4a8f-bdaf-1dc08487dbfe', '200 ml', NULL, '200 ml', '7611916153600', true, 0),
  ('14bad876-bacf-4ae3-9dd8-e904f57bd9f4', '5236549b-9a8a-4015-bebd-c82f495adcaa', '200 ml', NULL, '200 ml', '3596206176757', true, 0),
  ('3e9d8b9b-2442-4a20-9f3c-ffa0627a0ef1', '77d43f5b-9371-4243-b38a-29d3c17afaf7', '30 ml', NULL, '30 ml', '3596200077555', true, 0),
  ('86fa24ee-6e6d-49ac-b9c2-222a3e090337', 'daf9fd2a-3112-40cf-b8ad-8187f82bc5d0', NULL, NULL, NULL, '3660005089072', true, 0),
  ('e523e9a7-d53d-464d-bac4-92869a7b5866', '64ed6cfb-eafa-4189-b69d-c40608d9f237', '4.8 g', NULL, '4.8 g', '3660005432212', true, 0)
on conflict do nothing;
