-- =============================================================================
-- Baby 360 — 0012 · Droits RGPD et limitation de débit
--  * delete_my_account() : effacement du compte de l'utilisateur connecté
--      - seul membre du foyer : le foyer et toutes ses données sont effacés ;
--      - foyer partagé : le compte est effacé, les données partagées restent à
--        l'autre parent, qui devient propriétaire.
--    Les fichiers (Storage) sont supprimés AVANT par l'application, via l'API.
--  * consume_rate_limit() : limite par utilisateur et par action, commune à
--    toutes les instances du serveur (table dédiée, sans accès direct).
--  * purge_audit_logs() : purge du journal d'audit (service_role seulement).
-- =============================================================================

-- Les colonnes d'auteur (created_by, updated_by) passent à NULL quand le
-- compte est effacé (on delete set null). Les déclencheurs remettaient l'ancien
-- auteur (ou l'utilisateur en cours d'effacement) : l'effacement échouait.
create or replace function public.set_created_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
    new.created_at := now();
  else
    if new.created_by is null and old.created_by is not null
       and not exists (select 1 from public.profiles p where p.id = old.created_by) then
      new.created_by := null;            -- auteur effacé
    else
      new.created_by := old.created_by;  -- sinon immuable
    end if;
    new.created_at := old.created_at;
  end if;
  return new;
end $$;

create or replace function public.set_updated_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if new.updated_by is not null and not exists (select 1 from public.profiles p where p.id = new.updated_by) then
    new.updated_by := null;               -- compte en cours d'effacement
  end if;
  return new;
end $$;

create or replace function public.delete_my_account()
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_household_id uuid;
  v_role text;
  v_other uuid;
begin
  if v_uid is null then
    raise exception 'Authentification requise' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('baby360.ensure_household:' || v_uid::text, 0));
  select household_id, role into v_household_id, v_role from public.household_members where user_id = v_uid;

  if v_household_id is not null then
    perform 1 from public.households where id = v_household_id for update;
    select user_id into v_other from public.household_members
      where household_id = v_household_id and user_id <> v_uid limit 1;
    if v_other is null then
      delete from public.households where id = v_household_id;   -- cascade : toutes les données
      delete from public.audit_logs where household_id = v_household_id;
    else
      delete from public.household_members where household_id = v_household_id and user_id = v_uid;
      if v_role = 'owner' then   -- après le départ : un seul propriétaire par foyer
        update public.household_members set role = 'owner' where household_id = v_household_id and user_id = v_other;
      end if;
    end if;
  end if;

  delete from auth.users where id = v_uid;   -- cascade : profil, favoris
  return case when v_household_id is null then 'none' when v_other is null then 'household_deleted' else 'left_shared' end;
end $$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- -----------------------------------------------------------------------------
create table if not exists public.rate_limit_hits (
  user_id  uuid not null references auth.users (id) on delete cascade,
  action   text not null check (char_length(action) <= 40),
  hit_at   timestamptz not null default now()
);
create index if not exists rate_limit_hits_lookup on public.rate_limit_hits (user_id, action, hit_at);
alter table public.rate_limit_hits enable row level security;   -- aucune politique : accès par la fonction seulement
revoke all on public.rate_limit_hits from anon, authenticated;

create or replace function public.consume_rate_limit(p_action text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Authentification requise' using errcode = '28000';
  end if;
  if p_limit < 1 or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'Paramètres de limite invalides' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('baby360.rate:' || v_uid::text || ':' || p_action, 0));
  delete from public.rate_limit_hits
    where user_id = v_uid and action = p_action and hit_at < now() - make_interval(secs => p_window_seconds);
  select count(*) into v_count from public.rate_limit_hits where user_id = v_uid and action = p_action;
  if v_count >= p_limit then
    return false;
  end if;
  insert into public.rate_limit_hits (user_id, action) values (v_uid, p_action);
  return true;
end $$;

revoke execute on function public.consume_rate_limit(text, integer, integer) from public, anon;
grant execute on function public.consume_rate_limit(text, integer, integer) to authenticated;

-- -----------------------------------------------------------------------------
create or replace function public.purge_audit_logs(p_keep interval default interval '13 months')
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_deleted integer;
begin
  if p_keep < interval '1 month' then
    raise exception 'Durée de conservation trop courte' using errcode = '22023';
  end if;
  delete from public.audit_logs where created_at < now() - p_keep;
  get diagnostics v_deleted = row_count;
  delete from public.rate_limit_hits where hit_at < now() - interval '1 day';
  return v_deleted;
end $$;

revoke execute on function public.purge_audit_logs(interval) from public, anon, authenticated;
grant execute on function public.purge_audit_logs(interval) to service_role;
