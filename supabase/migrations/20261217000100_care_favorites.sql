-- =============================================================================
-- Baby 360 — 0015 · Lieux de soins en favori (pédiatre, PMI, urgences).
--
-- Les favoris restent personnels (politique favorites_own : user_id = auth.uid()).
-- Pas de clé étrangère vers care_places : l'import remplace cette table (truncate)
-- et un favori ne doit pas disparaître avec. Le nom est copié depuis l'annuaire
-- au moment de l'ajout, pour afficher un lieu qui n'y figurerait plus.
-- =============================================================================

alter table public.favorites add column if not exists care_place_id text;
alter table public.favorites add column if not exists care_place_label text;

alter table public.favorites drop constraint if exists favorites_one_target;
alter table public.favorites add constraint favorites_one_target
  check (num_nonnulls(product_id, promotion_id, care_place_id) = 1);

alter table public.favorites drop constraint if exists favorites_care_place_label;
alter table public.favorites add constraint favorites_care_place_label
  check (care_place_id is null
         or (char_length(care_place_id) between 1 and 200
             and care_place_label is not null and char_length(care_place_label) between 1 and 300));

create unique index if not exists favorites_care_place on public.favorites (user_id, care_place_id)
  where care_place_id is not null;
