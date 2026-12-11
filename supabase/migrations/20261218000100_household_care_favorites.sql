-- =============================================================================
-- Baby 360 — 0016 · Lieux de soins favoris partagés par le foyer.
--
-- Remplace les favoris personnels de la migration 0015 : un pédiatre, une PMI ou
-- un service d'urgences mis en favori par un parent est vu (et peut être retiré)
-- par l'autre parent. Les favoris existants sont recopiés dans le foyer de leur
-- auteur avant que les colonnes de « favorites » ne soient retirées : rien ne se perd.
-- Pas de clé étrangère vers care_places : l'import vide cette table, et un favori
-- doit survivre ; le nom est copié de l'annuaire au moment de l'ajout.
-- =============================================================================

create table if not exists public.household_care_favorites (
  id                uuid primary key default gen_random_uuid(),
  household_id      uuid not null references public.households (id) on delete cascade,
  care_place_id     text not null check (char_length(care_place_id) between 1 and 200),
  care_place_label  text not null check (char_length(care_place_label) between 1 and 300),
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  constraint household_care_favorites_unique unique (household_id, care_place_id)
);

drop trigger if exists household_care_favorites_created_by on public.household_care_favorites;
create trigger household_care_favorites_created_by before insert or update on public.household_care_favorites
  for each row execute function public.set_created_by();

alter table public.household_care_favorites enable row level security;
revoke all on public.household_care_favorites from anon, authenticated;
-- Ajout et retrait seulement : un favori ne se modifie pas.
grant select, insert, delete on public.household_care_favorites to authenticated;

drop policy if exists household_care_favorites_select_household on public.household_care_favorites;
create policy household_care_favorites_select_household on public.household_care_favorites for select to authenticated
  using (household_id in (select public.my_household_ids()));
drop policy if exists household_care_favorites_insert_household on public.household_care_favorites;
create policy household_care_favorites_insert_household on public.household_care_favorites for insert to authenticated
  with check (household_id in (select public.my_household_ids()));
drop policy if exists household_care_favorites_delete_household on public.household_care_favorites;
create policy household_care_favorites_delete_household on public.household_care_favorites for delete to authenticated
  using (household_id in (select public.my_household_ids()));

-- -----------------------------------------------------------------------------
-- Reprise des favoris personnels (0015), puis retour de « favorites » à son état
-- d'origine (produits et promotions). Rejouable : ne fait rien si c'est déjà fait.
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'favorites' and column_name = 'care_place_id') then
    execute $m$
      insert into public.household_care_favorites (household_id, care_place_id, care_place_label, created_by)
      select m.household_id, f.care_place_id, f.care_place_label, f.user_id
      from public.favorites f
      join public.household_members m on m.user_id = f.user_id
      where f.care_place_id is not null
      on conflict (household_id, care_place_id) do nothing
    $m$;
    -- Ces lignes viennent d'être recopiées dans le foyer de leur auteur.
    execute 'delete from public.favorites where care_place_id is not null';
    alter table public.favorites drop constraint if exists favorites_one_target;
    alter table public.favorites drop constraint if exists favorites_care_place_label;
    drop index if exists public.favorites_care_place;
    alter table public.favorites drop column care_place_label;
    alter table public.favorites drop column care_place_id;
    alter table public.favorites add constraint favorites_one_target check (num_nonnulls(product_id, promotion_id) = 1);
  end if;
end $$;

