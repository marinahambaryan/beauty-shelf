-- Admins see a person's name on their account page.
-- admin_get_user now also returns display_name, the name they show in the app (null when they
-- haven't set one). Reviews already shows it to admins (D101). Nothing else changes.

create or replace function public.admin_get_user(p_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  perform public.assert_admin();
  select jsonb_build_object(
    'id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
    'display_name', (select nullif(btrim(p.display_name), '') from public.profiles p where p.id = u.id),
    'is_suspended', coalesce(u.banned_until > now(), false),
    'is_admin', exists (select 1 from public.admins a where a.user_id = u.id),
    'is_self', u.id = auth.uid(),
    'library_count', (select count(*) from public.library_items li where li.user_id = u.id),
    'collection_count', (select count(*) from public.collections c where c.user_id = u.id and c.type = 'custom'),
    'shelf_count', (select count(*) from public.collections c where c.user_id = u.id and c.type = 'shelf'),
    'submissions', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'brand_name', s.brand_name,
                                          'status', s.status, 'created_at', s.created_at)
                       order by s.created_at desc)
      from public.catalog_submissions s where s.user_id = u.id
    ), '[]'::jsonb)
  ) into v
  from auth.users u where u.id = p_id;
  return v;
end $$;
