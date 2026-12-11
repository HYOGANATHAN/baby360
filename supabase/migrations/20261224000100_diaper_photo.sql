-- Photo facultative d'une couche : fichier privé du foyer (bucket baby-photos,
-- mêmes droits que la photo du bébé : lecture par le foyer, envoi avec le droit « suivi »).
-- La colonne ne peut désigner qu'un fichier du foyer de l'activité, et seulement pour une couche.

alter table public.baby_events add column if not exists photo_path text;

alter table public.baby_events drop constraint if exists baby_events_photo_path_check;
alter table public.baby_events add constraint baby_events_photo_path_check check (
  photo_path is null
  or (type = 'diaper'
      and photo_path ~ ('^' || household_id::text || '/[0-9a-f-]{36}\.(jpg|png|webp)$'))
);

comment on column public.baby_events.photo_path is
  'Photo facultative d''une couche : chemin « <foyer>/<uuid>.<ext> » dans le bucket privé baby-photos.';
