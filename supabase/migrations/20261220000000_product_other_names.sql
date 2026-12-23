-- D103 · Other names for a catalogue product.
-- Some products arrive named only in the brand's own script ("头皮精华露") or in capitals.
-- The admin can now give the name people read in English and keep the old one as an other
-- name: search finds a product by its name or any of its other names. Other names aren't
-- shown in the app. Up to 10, each 1–200 characters, none the same as the name.

alter table public.products
  add column if not exists other_names text[] not null default '{}'
  check (cardinality(other_names) <= 10);

create or replace function public.products_set_search_text()
returns trigger language plpgsql set search_path = public as $$
begin
  select lower(concat_ws(' ', b.name, new.name, array_to_string(new.other_names, ' ')))
    into new.search_text from public.brands b where b.id = new.brand_id;
  return new;
end $$;
revoke all on function public.products_set_search_text() from public, anon, authenticated;

drop trigger if exists products_search_text on public.products;
create trigger products_search_text before insert or update of name, brand_id, other_names on public.products
  for each row execute function public.products_set_search_text();

create or replace function public.admin_set_product_other_names(p_id uuid, p_names text[])
returns text[]
language plpgsql security definer set search_path = public as $$
declare
  v_name text;
  v_names text[];
begin
  perform public.assert_admin();
  select name into v_name from public.products where id = p_id;
  if v_name is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  select coalesce(array_agg(n order by first), '{}') into v_names
    from (select btrim(x) as n, min(o) as first
            from unnest(coalesce(p_names, '{}')) with ordinality as u(x, o)
           where btrim(x) <> '' and char_length(btrim(x)) <= 200 and lower(btrim(x)) <> lower(v_name)
           group by btrim(x)) d;
  if cardinality(v_names) > 10 then
    raise exception 'too_many_names' using errcode = '22023', hint = 'Keep it to 10 other names.';
  end if;
  update public.products set other_names = v_names where id = p_id;
  perform public.record_admin_action('product.other_names', 'product', p_id,
    case when cardinality(v_names) = 0 then 'Cleared the other names of ' || v_name
         else 'Other names of ' || v_name || ': ' || array_to_string(v_names, ', ') end);
  return v_names;
end $$;
revoke all on function public.admin_set_product_other_names(uuid, text[]) from public, anon;
grant execute on function public.admin_set_product_other_names(uuid, text[]) to authenticated;
