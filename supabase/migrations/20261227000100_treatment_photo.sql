-- =============================================================================
-- Baby 360 — 0025 · Photo d'un traitement et heures plus souples
-- * treatments.photo_path : photo facultative du médicament (boîte, flacon),
--   fichier privé du foyer dans le bucket baby-photos (mêmes droits que la
--   photo d'une couche) : « <foyer>/<uuid>.<ext> ».
-- * Ordre des heures vérifié seulement entre les moments utilisés : un
--   médicament pris une fois par jour le midi peut être donné à 13 h sans
--   toucher aux heures du matin et du soir.
-- Rien n'est supprimé ni réécrit dans les données existantes.
-- =============================================================================

alter table public.treatments add column if not exists photo_path text;

alter table public.treatments drop constraint if exists treatments_photo_path_check;
alter table public.treatments add constraint treatments_photo_path_check check (
  photo_path is null
  or photo_path ~ ('^' || household_id::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$')
);

comment on column public.treatments.photo_path is
  'Photo facultative du médicament : chemin « <foyer>/<uuid>.<ext> » dans le bucket privé baby-photos.';

alter table public.treatments drop constraint if exists treatments_times_order;
alter table public.treatments add constraint treatments_times_order check (
  (morning = 0 or noon = 0 or morning_at < noon_at)
  and (noon = 0 or evening = 0 or noon_at < evening_at)
  and (morning = 0 or evening = 0 or morning_at < evening_at)
);
