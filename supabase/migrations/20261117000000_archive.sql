-- Beauty Shelf — archive a product, with an optional reason (DECISIONS.md D37).
--
-- Archiving is for endings that aren't "used up": expired, didn't suit, gave away, lent,
-- lost or broke, or something else in your own words. The product keeps its status,
-- rating, notes and history; archived_at hides it from Used up · Have · Want, the
-- routine and reminders. Clearing archived_at brings it back. Lent products can carry
-- who has them and a date to be reminded.

alter table public.library_items
  add column if not exists archived_at timestamptz,
  add column if not exists archive_reason text,
  add column if not exists archive_note text,
  add column if not exists lent_to text,
  add column if not exists remind_on date;

alter table public.library_items drop constraint if exists library_items_archive_reason;
alter table public.library_items add constraint library_items_archive_reason
  check (archive_reason is null or archive_reason in ('expired', 'didnt_suit', 'gave_away', 'lent', 'lost', 'other'));
alter table public.library_items drop constraint if exists library_items_archive_shape;
alter table public.library_items add constraint library_items_archive_shape check (
  (archived_at is not null or (archive_reason is null and archive_note is null and lent_to is null and remind_on is null))
  and (archive_note is null or char_length(archive_note) <= 140)
  and (lent_to is null or (archive_reason = 'lent' and char_length(btrim(lent_to)) between 1 and 60))
);

-- Experience columns: the owner edits them (D9); RLS already limits rows.
grant update (archived_at, archive_reason, archive_note, lent_to, remind_on) on public.library_items to authenticated;

create index if not exists library_items_archived on public.library_items (user_id) where archived_at is not null;

alter type public.product_event_type add value if not exists 'archived';
alter type public.product_event_type add value if not exists 'restored';

-- Archiving takes a product off your routine shelf (other collections keep it).
create or replace function public.library_items_archived_leave_shelf()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.archived_at is null and new.archived_at is not null then
    delete from public.collection_items ci
     using public.collections c
     where ci.collection_id = c.id and c.type = 'shelf' and ci.library_item_id = new.id;
  end if;
  return null;
end $$;
create or replace trigger library_items_archived_leave_shelf after update of archived_at on public.library_items
  for each row execute function public.library_items_archived_leave_shelf();

-- History: as before, plus 'archived' (with its reason) and 'restored'.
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

create or replace trigger library_items_events after insert or update of ownership_status, opened_on, archived_at
  on public.library_items for each row execute function public.library_items_log_event();
