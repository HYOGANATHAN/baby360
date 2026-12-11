-- =============================================================================
-- 0020 : rythme réglé par bébé (compte à rebours du tableau de bord)
-- Écart entre deux repas et entre deux changes, en minutes ; vide = automatique
-- (d'après ses habitudes, sinon repère selon l'âge). Aucune donnée modifiée.
-- =============================================================================
alter table public.babies
  add column if not exists feed_interval_min integer check (feed_interval_min between 60 and 360),
  add column if not exists diaper_interval_min integer check (diaper_interval_min between 60 and 360);
