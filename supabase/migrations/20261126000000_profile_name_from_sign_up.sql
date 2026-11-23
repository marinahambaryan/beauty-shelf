-- Beauty Shelf — the name typed at sign-up becomes the profile's display name.
--
-- Sign-up sends the name as auth metadata ({ name }). handle_new_user() only created an empty
-- profile, so Settings showed no name and shared reviews had none, while the Profile header
-- fell back to the metadata. Now the trigger copies it (trimmed, 1–60 characters like the
-- display_name check) and existing profiles without a name are filled in once.

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_name text := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), 60), '');
begin
  insert into public.profiles (id, display_name) values (new.id, v_name) on conflict do nothing;
  insert into public.collections (user_id, type, name)
  values (new.id, 'shopping', 'Shopping List') on conflict do nothing;
  return new;
end $$;

update public.profiles p
set display_name = nullif(left(btrim(u.raw_user_meta_data ->> 'name'), 60), '')
from auth.users u
where u.id = p.id
  and p.display_name is null
  and nullif(btrim(coalesce(u.raw_user_meta_data ->> 'name', '')), '') is not null;
