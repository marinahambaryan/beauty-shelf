-- Beauty Shelf — Profile: your own order for Want, Have and Used up (D27).
--
-- Each library item gets a position within its status. "Custom order" on Profile sorts
-- by it: items without one (just added, or just moved here) come first, newest first,
-- then the ones you placed. Reordering goes through set_library_order, which writes
-- the whole tab at once.
--
-- A reorder is not an edit: it doesn't bump the item's version, so an item open in the
-- editor on another device isn't flagged as changed. Moving an item to another status
-- clears its position, so it lands at the top of its new tab.

alter table public.library_items add column if not exists position int;

create or replace function public.library_items_touch()
returns trigger language plpgsql as $$
begin
  if new.ownership_status is distinct from old.ownership_status then
    new.position := null;
  end if;
  -- Only the position changed: keep the version and the edit time as they were.
  if (to_jsonb(new) - 'position') = (to_jsonb(old) - 'position') then
    return new;
  end if;
  new.updated_at := now();
  new.version := old.version + 1;
  return new;
end $$;

drop trigger if exists library_items_touch on public.library_items;
create trigger library_items_touch before update on public.library_items
  for each row execute function public.library_items_touch();

create index if not exists library_items_user_position on public.library_items (user_id, ownership_status, position);

-- The full order of one tab, first to last. Only your own items in that status move.
create or replace function public.set_library_order(p_status public.ownership_status, p_item_ids uuid[])
returns void
language plpgsql security definer set search_path = public as $$
declare
  ids uuid[] := coalesce(p_item_ids, '{}');
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if cardinality(ids) <> (select count(distinct x) from unnest(ids) x) then
    raise exception 'duplicate items' using errcode = '22023';
  end if;
  update public.library_items li
     set position = o.ord - 1
    from unnest(ids) with ordinality o(id, ord)
   where li.id = o.id and li.user_id = auth.uid() and li.ownership_status = p_status;
end $$;

revoke all on function public.library_items_touch() from public, anon, authenticated;
revoke all on function public.set_library_order(public.ownership_status, uuid[]) from public, anon;
grant execute on function public.set_library_order(public.ownership_status, uuid[]) to authenticated;
