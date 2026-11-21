-- Beauty Shelf — reading a product's pack from a photo (D65).
--
-- The read-pack Edge Function sends the photo to an AI model that reads the brand, name,
-- shade or size and category off the pack. claim_pack_read() caps how often one person can
-- ask: 30 reads a day. The photo is never stored by this; only that a read happened.

create table if not exists public.pack_reads (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists pack_reads_user_at on public.pack_reads (user_id, at desc);
alter table public.pack_reads enable row level security;
revoke all on public.pack_reads from public, anon, authenticated;

create or replace function public.claim_pack_read()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_recent int;
begin
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from pack_reads where user_id = v_uid and at < now() - interval '2 days';
  select count(*) into v_recent from pack_reads where user_id = v_uid and at > now() - interval '1 day';
  if v_recent >= 30 then
    raise exception 'too_many_reads' using errcode = 'P0001';
  end if;
  insert into pack_reads (user_id) values (v_uid);
end $$;
revoke execute on function public.claim_pack_read() from public, anon;
grant execute on function public.claim_pack_read() to authenticated;
