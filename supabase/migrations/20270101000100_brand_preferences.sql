-- =============================================================================
-- Baby 360 — 0030 · Marques préférées du comparateur : une marque par produit
-- (couches, lingettes, lait infantile, biberons, sérum physiologique), partagée
-- par le foyer. Aucune ligne = toutes les marques. Le comparateur est ouvert à
-- tous les membres : RLS sur l'appartenance au foyer, sans domaine.
-- =============================================================================

create table if not exists public.brand_preferences (
  household_id  uuid not null references public.households (id) on delete cascade,
  item          text not null check (item in ('couches', 'lingettes', 'lait', 'biberons', 'serum')),
  brand         text not null check (char_length(trim(brand)) between 1 and 40),
  updated_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_at    timestamptz not null default now(),
  primary key (household_id, item)
);

alter table public.brand_preferences enable row level security;

-- Auteur imposé : celui qui enregistre, quoi qu'envoie l'application.
create or replace function public.set_brand_preference_author()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_by := (select auth.uid());
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists brand_preferences_author on public.brand_preferences;
create trigger brand_preferences_author before insert or update on public.brand_preferences
  for each row execute function public.set_brand_preference_author();

drop policy if exists brand_preferences_select_household on public.brand_preferences;
drop policy if exists brand_preferences_insert_household on public.brand_preferences;
drop policy if exists brand_preferences_update_household on public.brand_preferences;
drop policy if exists brand_preferences_delete_household on public.brand_preferences;
create policy brand_preferences_select_household on public.brand_preferences for select to authenticated
  using (household_id in (select public.my_household_ids()));
create policy brand_preferences_insert_household on public.brand_preferences for insert to authenticated
  with check (household_id in (select public.my_household_ids()));
create policy brand_preferences_update_household on public.brand_preferences for update to authenticated
  using (household_id in (select public.my_household_ids()))
  with check (household_id in (select public.my_household_ids()));
create policy brand_preferences_delete_household on public.brand_preferences for delete to authenticated
  using (household_id in (select public.my_household_ids()));

revoke all on public.brand_preferences from anon, authenticated;
grant select, insert, update, delete on public.brand_preferences to authenticated;
revoke all on function public.set_brand_preference_author() from public, anon;
