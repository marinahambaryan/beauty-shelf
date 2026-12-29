-- Beauty Shelf — report someone else's review (D129). Admins see it in the console and decide.

create table if not exists public.review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.product_reviews(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  reason text not null check (reason in ('offensive', 'spam', 'not_about_it', 'other')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
-- One open report per person and review.
create unique index if not exists review_reports_one_open on public.review_reports (review_id, user_id) where resolved_at is null;
create index if not exists review_reports_open on public.review_reports (review_id) where resolved_at is null;
create index if not exists review_reports_user on public.review_reports (user_id, created_at);

-- Only through the functions below: who reported what is nobody's business, the author's least of all.
alter table public.review_reports enable row level security;
revoke all on public.review_reports from anon, authenticated;

create or replace function public.report_review(p_review_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_author uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_reason is null or p_reason not in ('offensive', 'spam', 'not_about_it', 'other') then
    raise exception 'bad_reason' using errcode = '22023';
  end if;
  -- Only a written review on a product anyone can see: the only ones the app shows.
  select r.user_id into v_author
    from public.product_reviews r join public.products p on p.id = r.product_id
   where r.id = p_review_id and r.body is not null and p.is_public;
  if v_author is null then raise exception 'review_gone' using errcode = 'P0002'; end if;
  if v_author = auth.uid() then raise exception 'own_review' using errcode = '22023'; end if;
  if (select count(*) from public.review_reports where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many_reports' using errcode = 'P0001', hint = 'Thanks, that''s plenty for today.';
  end if;
  insert into public.review_reports (review_id, user_id, reason) values (p_review_id, auth.uid(), p_reason)
  on conflict (review_id, user_id) where resolved_at is null do nothing;
end $$;

-- Reviews with open reports, newest report first, with the reasons and who wrote each.
create or replace function public.admin_reported_reviews()
returns table (id uuid, product_id uuid, product_name text, rating smallint, body text, updated_at timestamptz,
               user_id uuid, author_name text, author_email text, reasons text[], last_reported_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.assert_admin();
  return query
    select r.id, r.product_id, p.name, r.rating, r.body, r.updated_at,
           r.user_id, nullif(btrim(pr.display_name), ''), u.email::text, x.reasons, x.last_at
      from (select rr.review_id, array_agg(rr.reason order by rr.created_at desc) as reasons, max(rr.created_at) as last_at
              from public.review_reports rr where rr.resolved_at is null group by rr.review_id) x
      join public.product_reviews r on r.id = x.review_id
      join public.products p on p.id = r.product_id
      left join public.profiles pr on pr.id = r.user_id
      left join auth.users u on u.id = r.user_id
     order by x.last_at desc, r.id;
end $$;

-- "It's fine": the reports are closed and the review stays.
create or replace function public.admin_resolve_review_reports(p_review_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_product text;
begin
  perform public.assert_admin();
  update public.review_reports set resolved_at = now() where review_id = p_review_id and resolved_at is null;
  if not found then return; end if;
  select p.name into v_product from public.product_reviews r join public.products p on p.id = r.product_id where r.id = p_review_id;
  perform public.record_admin_action('review.kept', 'review', p_review_id, 'Kept a reported review of ' || v_product);
end $$;

revoke all on function public.report_review(uuid, text), public.admin_reported_reviews(), public.admin_resolve_review_reports(uuid) from public, anon;
grant execute on function public.report_review(uuid, text), public.admin_reported_reviews(), public.admin_resolve_review_reports(uuid) to authenticated;
