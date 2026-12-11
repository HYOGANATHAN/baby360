-- Base de test jetable seulement : l'image supabase/postgres contient un schéma
-- auth ancien. On ajoute les colonnes que Supabase Auth (GoTrue) crée en vrai.
alter table auth.users add column if not exists banned_until timestamptz;
alter table auth.users add column if not exists email_confirmed_at timestamptz;
-- Essai sans compte : comptes anonymes et sessions (dernière activité)
alter table auth.users add column if not exists is_anonymous boolean not null default false;
create table if not exists auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table auth.sessions add column if not exists updated_at timestamptz default now();
grant all on auth.sessions to postgres;   -- comme sur Supabase (fermeture des sessions par l'admin)
