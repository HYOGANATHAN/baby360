-- =============================================================================
-- Baby 360 — 0031 · Marques préférées : plusieurs marques par produit (3 au
-- plus), au lieu d'une seule. La marque déjà choisie est reprise telle quelle.
-- Rejouable : ne fait rien si la colonne `brands` remplace déjà `brand`.
-- =============================================================================

alter table public.brand_preferences add column if not exists brands text[];

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'brand_preferences' and column_name = 'brand') then
    update public.brand_preferences set brands = array[brand] where brands is null;
    alter table public.brand_preferences drop column brand;
  end if;
end $$;

alter table public.brand_preferences alter column brands set not null;
alter table public.brand_preferences drop constraint if exists brand_preferences_brands_count;
alter table public.brand_preferences add constraint brand_preferences_brands_count
  check (cardinality(brands) between 1 and 3);

-- Auteur imposé, et chaque marque vérifiée : 1 à 40 caractères, sans doublon.
create or replace function public.set_brand_preference_author()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if exists (select 1 from unnest(new.brands) b where b is null or char_length(trim(b)) not between 1 and 40)
     or (select count(distinct b) from unnest(new.brands) b) <> cardinality(new.brands) then
    raise exception 'Marques invalides' using errcode = '23514';
  end if;
  new.updated_by := (select auth.uid());
  new.updated_at := now();
  return new;
end $$;

revoke all on function public.set_brand_preference_author() from public, anon;
