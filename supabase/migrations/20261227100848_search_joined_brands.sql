-- Beauty Shelf — search finds a brand typed as one word.
--
-- "roundlab" finds Round Lab, "tangleteezer" finds Tangle Teezer, "drjart" finds Dr. Jart+. Only
-- the brand is joined, not the product's name: joined names match by accident across two words.

-- As in 20261227000000_match_accents.sql, plus the brand as one word when it isn't one already.
create or replace function public.products_set_search_text()
returns trigger language plpgsql set search_path = public as $$
declare
  v_brand text;
begin
  select b.name, public.fold_text(concat_ws(' ', b.name, new.name, array_to_string(new.other_names, ' ')))
    into v_brand, new.search_text from public.brands b where b.id = new.brand_id;
  if new.search_text like '%''%' then
    new.search_text := new.search_text || ' ' || replace(new.search_text, '''', '');
  end if;
  if position(public.brand_key(v_brand) in new.search_text) = 0 then
    new.search_text := new.search_text || ' ' || public.brand_key(v_brand);
  end if;
  return new;
end $$;

-- What's already there, rebuilt by the trigger.
update public.products set name = name;
