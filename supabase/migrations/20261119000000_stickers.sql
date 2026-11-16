-- Beauty Shelf — a product can be in several places at once, shown as stickers (DECISIONS.md D42).
--
-- Where a product is *now* stays `ownership_status` (Have, Want or Used up). Two things are added:
-- 1. `on_list`: you want to buy it again while you still have it, or after using it up. A product
--    in Want is on your list by definition, so the flag stays false there; buying it again clears it.
-- 2. `times_used_up`: how many times you've used it up, kept by the database (never written by the
--    app) and backfilled from the history.
-- Putting it on or taking it off your list is recorded in the history ('listed', 'unlisted').

alter table public.library_items
  add column if not exists on_list boolean not null default false,
  add column if not exists times_used_up integer not null default 0 check (times_used_up >= 0);

grant update (on_list) on public.library_items to authenticated;

alter type public.product_event_type add value if not exists 'listed';
alter type public.product_event_type add value if not exists 'unlisted';

update public.library_items li
   set times_used_up = greatest(
     (select count(*) from public.product_events e where e.library_item_id = li.id and e.event_type = 'finished'),
     case when li.ownership_status = 'finished' then 1 else 0 end);

create or replace function public.library_items_list_rules()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.times_used_up := case when new.ownership_status = 'finished' then 1 else 0 end;
  else
    new.times_used_up := old.times_used_up
      + case when new.ownership_status = 'finished' and old.ownership_status is distinct from 'finished' then 1 else 0 end;
    if old.ownership_status = 'finished' and new.ownership_status = 'owned' then
      new.on_list := false;
    end if;
  end if;
  if new.ownership_status = 'wishlist' then
    new.on_list := false;
  end if;
  return new;
end $$;

drop trigger if exists library_items_list_rules on public.library_items;
create trigger library_items_list_rules
  before insert or update on public.library_items
  for each row execute function public.library_items_list_rules();

create or replace function public.library_items_log_event()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  ev public.product_event_type;
begin
  if tg_op = 'INSERT' then
    insert into public.product_events (library_item_id, user_id, event_type, to_status)
    values (new.id, new.user_id, 'added', new.ownership_status);
    if new.opened_on is not null then
      insert into public.product_events (library_item_id, user_id, event_type, to_status, metadata)
      values (new.id, new.user_id, 'opened', new.ownership_status, jsonb_build_object('opened_on', new.opened_on));
    end if;
    return null;
  end if;

  if new.ownership_status is distinct from old.ownership_status then
    ev := case
      when new.ownership_status = 'finished' then 'finished'
      when old.ownership_status = 'finished' and new.ownership_status = 'owned' then 'repurchased'
      else 'status_changed'
    end;
    insert into public.product_events (library_item_id, user_id, event_type, from_status, to_status)
    values (new.id, new.user_id, ev, old.ownership_status, new.ownership_status);
  end if;
  -- On your list (D42): only when you change it yourself; buying it again clears it quietly.
  if new.on_list is distinct from old.on_list and new.ownership_status = old.ownership_status then
    insert into public.product_events (library_item_id, user_id, event_type, to_status)
    values (new.id, new.user_id, case when new.on_list then 'listed' else 'unlisted' end::public.product_event_type, new.ownership_status);
  end if;
  if old.opened_on is null and new.opened_on is not null then
    insert into public.product_events (library_item_id, user_id, event_type, to_status, metadata)
    values (new.id, new.user_id, 'opened', new.ownership_status, jsonb_build_object('opened_on', new.opened_on));
  end if;
  if old.archived_at is null and new.archived_at is not null then
    insert into public.product_events (library_item_id, user_id, event_type, to_status, metadata)
    values (new.id, new.user_id, 'archived', new.ownership_status,
            jsonb_strip_nulls(jsonb_build_object('reason', new.archive_reason, 'lent_to', new.lent_to)));
  elsif old.archived_at is not null and new.archived_at is null then
    insert into public.product_events (library_item_id, user_id, event_type, to_status)
    values (new.id, new.user_id, 'restored', new.ownership_status);
  end if;
  return null;
end $$;
create or replace trigger library_items_events after insert or update of ownership_status, opened_on, archived_at, on_list
  on public.library_items for each row execute function public.library_items_log_event();
