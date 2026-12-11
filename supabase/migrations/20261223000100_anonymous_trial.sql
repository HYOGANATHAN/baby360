-- =============================================================================
-- 0021 : essai sans compte (connexion anonyme de Supabase Auth)
-- Un compte anonyme a son propre foyer, comme un compte normal (même RLS).
-- Limites : il n'invite personne et n'envoie aucun fichier (documents, photos)
-- tant qu'il n'a pas créé son compte (e-mail et mot de passe), ce qui garde ses
-- données. Les comptes anonymes inactifs depuis 30 jours sont effacés par
-- purge_anonymous_users(), réservée à service_role (à planifier).
-- À activer côté Supabase : Authentication → Sign In / Providers →
-- « Allow anonymous sign-ins ».
-- =============================================================================

-- Le jeton signé par Supabase Auth porte is_anonymous (même lecture que auth.jwt()).
create or replace function public.is_anonymous_user()
returns boolean language sql stable set search_path = '' as $$
  select coalesce((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'is_anonymous')::boolean, false)
$$;
revoke execute on function public.is_anonymous_user() from public, anon;
grant execute on function public.is_anonymous_user() to authenticated;

-- Fichiers : politiques restrictives (s'ajoutent en ET aux politiques existantes).
-- Sans schéma storage (base de test jetable), rien à faire.
do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'storage.objects absent : politiques de fichiers ignorées';
    return;
  end if;
  drop policy if exists "essai sans compte : pas d'envoi de fichier" on storage.objects;
  create policy "essai sans compte : pas d'envoi de fichier" on storage.objects
    as restrictive for insert to authenticated
    with check (not (select public.is_anonymous_user()));
  drop policy if exists "essai sans compte : pas de remplacement de fichier" on storage.objects;
  create policy "essai sans compte : pas de remplacement de fichier" on storage.objects
    as restrictive for update to authenticated
    using (not (select public.is_anonymous_user()));
end $$;

-- Invitations : refusées pour un compte d'essai, même par les fonctions
-- security definer (déclencheur).
create or replace function public.block_anonymous_invitation()
returns trigger language plpgsql set search_path = '' as $$
begin
  if public.is_anonymous_user() then
    raise exception 'Créez votre compte pour inviter un proche.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.block_anonymous_invitation() from public, anon, authenticated;
drop trigger if exists block_anonymous_invitation on public.household_invitations;
create trigger block_anonymous_invitation before insert on public.household_invitations
  for each row execute function public.block_anonymous_invitation();

-- Purge des comptes d'essai inactifs (dernière activité de session).
create or replace function public.purge_anonymous_users(p_days integer default 30)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  if p_days < 1 then
    raise exception 'Durée invalide.' using errcode = '22023';
  end if;
  for v_id in
    select u.id from auth.users u
     where u.is_anonymous
       and coalesce((select max(s.updated_at) from auth.sessions s where s.user_id = u.id), u.last_sign_in_at, u.created_at)
           < now() - make_interval(days => p_days)
  loop
    perform public.delete_account_internal(v_id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;
revoke execute on function public.purge_anonymous_users(integer) from public, anon, authenticated;
grant execute on function public.purge_anonymous_users(integer) to service_role;
