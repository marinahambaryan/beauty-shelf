-- D111 · "Recently added" on Profile means recently put in that tab.
-- Profile sorted each tab by when the product first entered your library, so a product moved
-- from Want to Have (or used up, or brought back) landed in the middle of the tab, often below
-- the fold, and looked as if the move hadn't happened. The database now keeps when a product
-- arrived where it is (`moved_in_at`) and when it went on your list (`listed_at`); only it
-- writes them.

alter table public.library_items
  add column if not exists moved_in_at timestamptz not null default now(),
  add column if not exists listed_at timestamptz;

-- From the history: the latest time it reached its current place, else when it was added.
update public.library_items li
   set moved_in_at = coalesce((
         select max(e.occurred_at) from public.product_events e
          where e.library_item_id = li.id
            and e.event_type in ('added', 'status_changed', 'finished', 'repurchased', 'purchased', 'restored')
            and e.to_status = li.ownership_status), li.created_at),
       listed_at = case when li.on_list then coalesce((
         select max(e.occurred_at) from public.product_events e
          where e.library_item_id = li.id and e.event_type = 'listed'), li.updated_at) end;

create or replace function public.library_items_list_rules()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.times_used_up := case when new.ownership_status = 'finished' then 1 else 0 end;
    new.moved_in_at := now();
    new.listed_at := case when new.on_list then now() end;
  else
    new.times_used_up := old.times_used_up
      + case when new.ownership_status = 'finished' and old.ownership_status is distinct from 'finished' then 1 else 0 end;
    if old.ownership_status = 'finished' and new.ownership_status <> 'finished'
       and old.finished_at is not null and new.finished_at is null then
      new.times_used_up := greatest(old.times_used_up - 1, 0);
    end if;
    if old.ownership_status = 'finished' and new.ownership_status = 'owned' then
      new.on_list := false;
    end if;
    -- Moved to another place, or brought back from Archived: it's new there.
    if new.ownership_status is distinct from old.ownership_status
       or (old.archived_at is not null and new.archived_at is null) then
      new.moved_in_at := now();
    else
      new.moved_in_at := old.moved_in_at;
    end if;
  end if;
  if new.ownership_status = 'wishlist' then
    new.on_list := false;
  end if;
  -- On your list since…; off the list, no date.
  if not new.on_list then
    new.listed_at := null;
  elsif tg_op = 'UPDATE' and not old.on_list then
    new.listed_at := now();
  elsif tg_op = 'UPDATE' then
    new.listed_at := old.listed_at;
  end if;
  return new;
end $$;
