-- D107 follow-up · Admins can read catalog-images rows in storage, so deleting works.
-- The Storage API only deletes objects the caller may also select; admins could add, change
-- and delete catalogue photos but not select them, so every delete from the console (a
-- replaced photo, "Delete unused photos", discardStored) silently removed nothing.
drop policy if exists "catalog images: admins read" on storage.objects;
create policy "catalog images: admins read" on storage.objects for select to authenticated
  using (bucket_id = 'catalog-images' and public.is_admin());
