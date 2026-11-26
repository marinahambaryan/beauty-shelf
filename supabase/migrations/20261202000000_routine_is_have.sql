-- Beauty Shelf — the routine shelf only holds products in Have (DECISIONS.md D72).
--
-- Home's routine is what you use now, picked from Have. A product that leaves Have (moved to
-- Want because you never had it, or used up) used to stay on the routine. Now it leaves, the
-- same way archiving takes a product off (20261117000000_archive.sql). Other collections keep it.

create or replace function public.library_items_left_have_leave_shelf()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.ownership_status = 'owned' and new.ownership_status <> 'owned' then
    delete from public.collection_items ci
     using public.collections c
     where ci.collection_id = c.id and c.type = 'shelf' and ci.library_item_id = new.id;
  end if;
  return null;
end $$;
drop trigger if exists library_items_left_have_leave_shelf on public.library_items;
create trigger library_items_left_have_leave_shelf after update of ownership_status on public.library_items
  for each row execute function public.library_items_left_have_leave_shelf();

-- Tidy up what's already there: routine products that aren't in Have any more.
delete from public.collection_items ci
 using public.collections c, public.library_items li
 where ci.collection_id = c.id and c.type = 'shelf'
   and li.id = ci.library_item_id and li.ownership_status <> 'owned';
