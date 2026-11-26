-- Beauty Shelf — "Not used up after all" (DECISIONS.md D71).
--
-- Turning Have off used to always mean "used it up", so a product you never had landed in
-- Empties. The app now asks; and a product put in Empties by mistake can be taken out again:
-- the app moves it to Have or Want and clears finished_at in the same update. That one change
-- takes one off times_used_up (which only the database writes) and removes the latest
-- 'Used up' line from its history. Buying it again (Have, keeping finished_at) is unchanged.

create or replace function public.library_items_list_rules()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.times_used_up := case when new.ownership_status = 'finished' then 1 else 0 end;
  else
    new.times_used_up := old.times_used_up
      + case when new.ownership_status = 'finished' and old.ownership_status is distinct from 'finished' then 1 else 0 end;
    -- Not used up after all: out of Empties with its used-up date cleared.
    if old.ownership_status = 'finished' and new.ownership_status <> 'finished'
       and old.finished_at is not null and new.finished_at is null then
      new.times_used_up := greatest(old.times_used_up - 1, 0);
    end if;
    if old.ownership_status = 'finished' and new.ownership_status = 'owned' then
      new.on_list := false;
    end if;
  end if;
  if new.ownership_status = 'wishlist' then
    new.on_list := false;
  end if;
  return new;
end $$;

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

  -- Not used up after all (D71): the 'Used up' line goes from the history instead of a new line.
  if old.ownership_status = 'finished' and new.ownership_status <> 'finished'
     and old.finished_at is not null and new.finished_at is null then
    delete from public.product_events
     where id = (select id from public.product_events
                  where library_item_id = new.id and event_type = 'finished'
                  order by occurred_at desc limit 1);
  elsif new.ownership_status is distinct from old.ownership_status then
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
