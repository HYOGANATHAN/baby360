-- Base de test jetable seulement : l'image supabase/postgres contient un schéma
-- auth ancien. On ajoute les colonnes que Supabase Auth (GoTrue) crée en vrai.
alter table auth.users add column if not exists banned_until timestamptz;
alter table auth.users add column if not exists email_confirmed_at timestamptz;
