-- D102 · Security tidy-up (Supabase advisor, 11 Dec test pass).
-- 1. Functions with no fixed search_path get `public`, so a caller's search_path can't change
--    which table or function a name means. They already write public.x where it matters.
-- 2. Trigger functions can't be called over the API (Postgres refuses to run them outside a
--    trigger, and firing a trigger doesn't check EXECUTE), so nobody needs EXECUTE on them:
--    revoked from everyone, as product_reviews_rules already was.
-- 3. Signed-out visitors get nothing (D9): count_catalog and brand_key lose their anon grant.
-- Leaked-password protection is an Auth setting, turned on in the dashboard, not here.

alter function public.touch_row() set search_path = public;
alter function public.products_set_search_text() set search_path = public;
alter function public.library_items_cleanup_personal() set search_path = public;
alter function public.shelf_capacity() set search_path = public;
alter function public.library_items_check_owner() set search_path = public;
alter function public.library_items_status_rules() set search_path = public;
alter function public.collection_items_guard() set search_path = public;
alter function public.search_patterns(text) set search_path = public;
alter function public.library_items_touch() set search_path = public;
alter function public.personal_products_photo_changed() set search_path = public;
alter function public.brand_key(text) set search_path = public;

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;

revoke all on function public.count_catalog(text, public.product_category) from public, anon;
grant execute on function public.count_catalog(text, public.product_category) to authenticated;
revoke all on function public.brand_key(text) from public, anon;
grant execute on function public.brand_key(text) to authenticated;
