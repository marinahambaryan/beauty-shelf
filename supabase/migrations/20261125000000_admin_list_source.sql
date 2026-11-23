-- Beauty Shelf — the admin Review shelf says which products came from a shop link (D22, D38).
-- admin_list_submissions now also returns source_url. Nothing else changes.

create or replace function public.admin_list_submissions(
  p_status public.submission_status default 'pending', p_limit int default 50, p_offset int default 0
)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_limit int := least(greatest(p_limit, 1), 100);
begin
  perform public.assert_admin();
  return jsonb_build_object(
    'total', (select count(*) from public.catalog_submissions s where s.status = p_status),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r)) from (
        select s.id, s.brand_name, s.name, s.category, s.variant_label, s.image_path, s.note, s.status,
               s.review_note, s.reviewed_at, s.created_at, s.product_id, s.source_url, u.email as submitted_by
        from public.catalog_submissions s
        join auth.users u on u.id = s.user_id
        where s.status = p_status
        -- Oldest first while waiting, newest first once reviewed.
        order by case when p_status = 'pending' then s.created_at end asc,
                 s.reviewed_at desc nulls last
        limit v_limit offset greatest(p_offset, 0)
      ) r
    ), '[]'::jsonb)
  );
end $$;

-- create or replace keeps the grants from 20261102000000_admin.sql; restated so this file stands alone.
revoke all on function public.admin_list_submissions(public.submission_status, int, int) from public, anon;
grant execute on function public.admin_list_submissions(public.submission_status, int, int) to authenticated;
