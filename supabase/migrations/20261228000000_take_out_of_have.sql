-- D127 · Take a product out of Have, and leave Empties as it was.
-- A product you used up, bought again and never really had is in Have and in Empties. Moving it
-- to Empties counted it as used up once more, and moving it to Want put it in Want, so there was
-- no way to take it out of Have only. take_out_of_have does that in one step: the count, the
-- used-up date and the history of the ones you finished stay; what belonged to the one you never
-- had (its opening and pack dates, "Bought again") goes.

-- As in 20261226000000_moved_in_at.sql, plus: not counted while take_out_of_have is at work.
create or replace function public.library_items_list_rules()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.times_used_up := case when new.ownership_status = 'finished' then 1 else 0 end;
    new.moved_in_at := now();
    new.listed_at := case when new.on_list then now() end;
  else
    new.times_used_up := old.times_used_up
      + case when new.ownership_status = 'finished' and old.ownership_status is distinct from 'finished'
                  and coalesce(current_setting('beauty_shelf.out_of_have', true), '') <> 'on' then 1 else 0 end;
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

create or replace function public.take_out_of_have(p_library_item_id uuid, p_expected_version int)
returns int language plpgsql security definer set search_path = public as $$
declare
  li public.library_items;
  v_last timestamptz;
  v_version int;
begin
  select * into li from public.library_items
   where id = p_library_item_id and user_id = auth.uid()
     for update;
  if li.id is null then
    raise exception 'library item not found' using errcode = 'P0002';
  end if;
  if li.version <> p_expected_version then
    raise exception 'version_conflict' using errcode = 'P0001';
  end if;
  -- Only one that's in Empties as well: without that, out of Have is out of your products.
  if li.ownership_status <> 'owned' or li.times_used_up = 0 then
    raise exception 'not_in_empties' using errcode = '22023';
  end if;

  select max(occurred_at) into v_last from public.product_events
   where library_item_id = li.id
     and (event_type = 'finished' or (event_type = 'added' and to_status = 'finished'));

  perform set_config('beauty_shelf.out_of_have', 'on', true);
  update public.library_items
     set ownership_status = 'finished', usage_status = null, opened_on = null, pack_expires_on = null
   where id = li.id
  returning version into v_version;
  perform set_config('beauty_shelf.out_of_have', '', true);

  -- Its history from the last one you finished on: this one was never opened, bought or used up.
  delete from public.product_events
   where library_item_id = li.id
     and event_type in ('finished', 'repurchased', 'purchased', 'opened')
     and occurred_at > coalesce(v_last, now() - interval '1 microsecond');
  return v_version;
end $$;

revoke all on function public.take_out_of_have(uuid, int) from public, anon;
grant execute on function public.take_out_of_have(uuid, int) to authenticated;
