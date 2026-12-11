-- =============================================================================
-- Baby 360 — 0013 · Console d'administration.
--
-- Aucune clé secrète (service_role) dans l'application : chaque action passe
-- par une fonction « security definer » qui refuse tout compte non
-- administrateur (is_admin) et écrit une ligne dans audit_logs.
--
--  * Comptes : liste, nouveau mot de passe, blocage, rôle admin, suppression.
--    Un administrateur ne peut ni se bloquer, ni se retirer le rôle, ni se
--    supprimer lui-même ici (pas de verrouillage accidentel).
--  * Données : parcours, modification et suppression ligne par ligne de toute
--    table publique ayant une clé primaire. Nom de table vérifié dans le
--    catalogue, identifiants entre guillemets (format %I), valeurs converties
--    par jsonb_populate_record : pas d'injection SQL possible.
--    Colonnes « secrètes » (token, hash, secret, password) jamais renvoyées.
--  * Un compte bloqué perd l'accès aux données dès sa requête suivante
--    (my_household_ids et is_admin l'ignorent), ses sessions sont fermées et
--    Supabase Auth refuse sa connexion (banned_until).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Compte bloqué ?
-- -----------------------------------------------------------------------------
create or replace function public.is_user_blocked(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select u.banned_until > now() from auth.users u where u.id = p_user), false);
$$;
revoke execute on function public.is_user_blocked(uuid) from public, anon, authenticated;

create or replace function public.my_account_blocked()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_user_blocked((select auth.uid()));
$$;
revoke execute on function public.my_account_blocked() from public, anon;
grant execute on function public.my_account_blocked() to authenticated;

create or replace function public.my_household_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select m.household_id from public.household_members m
  where m.user_id = (select auth.uid())
    and not public.is_user_blocked((select auth.uid()));
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = (select auth.uid())), false)
     and not public.is_user_blocked((select auth.uid()));
$$;

-- Garde commune : lève une erreur si l'appelant n'est pas administrateur.
create or replace function public.assert_admin()
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Authentification requise' using errcode = '28000';
  end if;
  if not public.is_admin() then
    raise exception 'Action réservée aux administrateurs' using errcode = '42501';
  end if;
  return auth.uid();
end $$;
revoke execute on function public.assert_admin() from public, anon, authenticated;

-- Ferme toutes les sessions d'un compte (les tables varient selon la version d'Auth).
create or replace function public.close_user_sessions(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if to_regclass('auth.refresh_tokens') is not null then
    execute 'delete from auth.refresh_tokens where user_id::text = $1' using p_user::text;
  end if;
  if to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where user_id = $1' using p_user;
  end if;
end $$;
revoke execute on function public.close_user_sessions(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Suppression d'un compte (partagée par « Supprimer mon compte » et l'admin)
-- -----------------------------------------------------------------------------
create or replace function public.delete_account_internal(p_uid uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_household_id uuid;
  v_role text;
  v_other uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('baby360.ensure_household:' || p_uid::text, 0));
  select household_id, role into v_household_id, v_role from public.household_members where user_id = p_uid;

  if v_household_id is not null then
    perform 1 from public.households where id = v_household_id for update;
    select user_id into v_other from public.household_members
      where household_id = v_household_id and user_id <> p_uid limit 1;
    if v_other is null then
      delete from public.households where id = v_household_id;   -- cascade : toutes les données
      delete from public.audit_logs where household_id = v_household_id;
    else
      delete from public.household_members where household_id = v_household_id and user_id = p_uid;
      if v_role = 'owner' then   -- après le départ : un seul propriétaire par foyer
        update public.household_members set role = 'owner' where household_id = v_household_id and user_id = v_other;
      end if;
    end if;
  end if;

  delete from auth.users where id = p_uid;   -- cascade : profil, favoris
  return case when v_household_id is null then 'none' when v_other is null then 'household_deleted' else 'left_shared' end;
end $$;
revoke execute on function public.delete_account_internal(uuid) from public, anon, authenticated;

create or replace function public.delete_my_account()
returns text language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Authentification requise' using errcode = '28000';
  end if;
  return public.delete_account_internal(auth.uid());
end $$;

-- -----------------------------------------------------------------------------
-- Comptes
-- -----------------------------------------------------------------------------
create or replace function public.admin_users(p_search text default '', p_limit integer default 50, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_search text := lower(trim(coalesce(p_search, '')));
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_total integer;
  v_rows jsonb;
begin
  perform public.assert_admin();
  with base as (
    select u.id, u.email::text as email, p.display_name, coalesce(p.is_admin, false) as is_admin,
           u.created_at, u.last_sign_in_at, u.email_confirmed_at,
           (u.banned_until is not null and u.banned_until > now()) as blocked,
           m.household_id, h.name as household_name, m.role,
           (select count(*) from public.household_members m2 where m2.household_id = m.household_id)::int as household_members
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.household_members m on m.user_id = u.id
    left join public.households h on h.id = m.household_id
    where v_search = ''
       or u.id::text = v_search
       or strpos(lower(coalesce(u.email::text, '')), v_search) > 0
       or strpos(lower(coalesce(p.display_name, '')), v_search) > 0
  )
  select (select count(*) from base)::int,
         coalesce((select jsonb_agg(to_jsonb(b) order by b.created_at desc)
                   from (select * from base order by created_at desc limit v_limit offset greatest(coalesce(p_offset, 0), 0)) b), '[]'::jsonb)
    into v_total, v_rows;
  return jsonb_build_object('total', v_total, 'rows', v_rows);
end $$;

create or replace function public.admin_set_password(p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if char_length(coalesce(p_password, '')) < 8 or char_length(p_password) > 72
     or p_password !~ '[A-Za-z]' or p_password !~ '[0-9]' then
    raise exception 'Mot de passe trop faible (8 à 72 caractères, une lettre et un chiffre)' using errcode = '22023';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now()
   where id = p_user;
  if not found then
    raise exception 'Compte introuvable' using errcode = 'P0002';
  end if;
  perform public.close_user_sessions(p_user);
  perform public.log_audit(null, 'admin_set_password', 'users', p_user::text, '{}'::jsonb);   -- jamais le mot de passe
end $$;

create or replace function public.admin_set_blocked(p_user uuid, p_blocked boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.assert_admin() = p_user then
    raise exception 'Vous ne pouvez pas bloquer votre propre compte' using errcode = '22023';
  end if;
  -- Date lointaine plutôt que 'infinity', que Supabase Auth (Go) ne sait pas lire.
  update auth.users set banned_until = case when p_blocked then now() + interval '100 years' else null end, updated_at = now()
   where id = p_user;
  if not found then
    raise exception 'Compte introuvable' using errcode = 'P0002';
  end if;
  if p_blocked then
    perform public.close_user_sessions(p_user);
  end if;
  perform public.log_audit(null, case when p_blocked then 'admin_block' else 'admin_unblock' end, 'users', p_user::text, '{}'::jsonb);
end $$;

create or replace function public.admin_set_admin(p_user uuid, p_is_admin boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.assert_admin() = p_user and not p_is_admin then
    raise exception 'Vous ne pouvez pas retirer votre propre rôle administrateur' using errcode = '22023';
  end if;
  update public.profiles set is_admin = p_is_admin where id = p_user;
  if not found then
    raise exception 'Compte introuvable' using errcode = 'P0002';
  end if;
  perform public.log_audit(null, case when p_is_admin then 'admin_grant' else 'admin_revoke' end, 'users', p_user::text, '{}'::jsonb);
end $$;

create or replace function public.admin_delete_user(p_user uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_result text;
begin
  if public.assert_admin() = p_user then
    raise exception 'Utilisez « Supprimer mon compte » dans les paramètres pour votre propre compte' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'Compte introuvable' using errcode = 'P0002';
  end if;
  v_result := public.delete_account_internal(p_user);
  perform public.log_audit(null, 'admin_delete_user', 'users', p_user::text, jsonb_build_object('result', v_result));
  return v_result;
end $$;

-- -----------------------------------------------------------------------------
-- Données : description d'une table autorisée
-- -----------------------------------------------------------------------------
create or replace function public.admin_table_meta(p_table text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_oid oid;
  v_pk text[];
  v_cols jsonb;
begin
  select c.oid into v_oid
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and c.relname = p_table;
  if v_oid is null then
    raise exception 'Table inconnue' using errcode = '22023';
  end if;
  select array_agg(a.attname::text order by array_position(i.indkey::int2[], a.attnum))
    into v_pk
    from pg_catalog.pg_index i
    join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
   where i.indrelid = v_oid and i.indisprimary;
  if v_pk is null then
    raise exception 'Table sans clé primaire : non gérée ici' using errcode = '22023';
  end if;
  select jsonb_agg(jsonb_build_object(
           'name', a.attname,
           'type', pg_catalog.format_type(a.atttypid, a.atttypmod),
           'nullable', not a.attnotnull,
           'pk', a.attname = any (v_pk),
           'masked', a.attname ~* '(token|hash|secret|password)',
           'editable', not (a.attname = any (v_pk))
                       and a.attname not in ('created_at', 'created_by', 'updated_at', 'updated_by')
                       and a.attname !~* '(token|hash|secret|password)'
                       and a.attgenerated = '' and a.attidentity = ''
                       and not (p_table = 'profiles' and a.attname = 'is_admin')
                       and p_table <> 'audit_logs'
         ) order by a.attnum)
    into v_cols
    from pg_catalog.pg_attribute a
   where a.attrelid = v_oid and a.attnum > 0 and not a.attisdropped;
  return jsonb_build_object('table', p_table, 'pk', to_jsonb(v_pk), 'columns', v_cols,
                            'can_delete', p_table not in ('audit_logs', 'profiles'));
end $$;
revoke execute on function public.admin_table_meta(text) from public, anon, authenticated;

create or replace function public.admin_tables()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_name text;
  v_count bigint;
  v_out jsonb := '[]'::jsonb;
begin
  perform public.assert_admin();
  for v_name in
    select c.relname::text from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'
       and exists (select 1 from pg_catalog.pg_index i where i.indrelid = c.oid and i.indisprimary)
     order by c.relname
  loop
    execute format('select count(*) from public.%I', v_name) into v_count;
    v_out := v_out || jsonb_build_object('table', v_name, 'rows', v_count);
  end loop;
  return v_out;
end $$;

create or replace function public.admin_table_rows(p_table text, p_search text default '', p_limit integer default 25, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_meta jsonb;
  v_masked text[];
  v_order text;
  v_search text := lower(trim(coalesce(p_search, '')));
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_total bigint;
  v_rows jsonb;
begin
  perform public.assert_admin();
  v_meta := public.admin_table_meta(p_table);
  select coalesce(array_agg(c ->> 'name'), '{}') into v_masked
    from jsonb_array_elements(v_meta -> 'columns') c where (c ->> 'masked')::boolean;
  select case
           when exists (select 1 from jsonb_array_elements(v_meta -> 'columns') c where c ->> 'name' = 'created_at')
             then 'created_at desc nulls last'
           else (select string_agg(format('%I', k), ', ') from jsonb_array_elements_text(v_meta -> 'pk') k)
         end into v_order;

  execute format('select count(*) from public.%I t where $1 = '''' or strpos(lower(t::text), $1) > 0', p_table)
    into v_total using v_search;
  execute format(
    'select coalesce(jsonb_agg(x.j), ''[]''::jsonb) from (
       select to_jsonb(t) - $2 as j from public.%I t
        where $1 = '''' or strpos(lower(t::text), $1) > 0
        order by %s limit $3 offset $4) x', p_table, v_order)
    into v_rows using v_search, v_masked, v_limit, greatest(coalesce(p_offset, 0), 0);
  return v_meta || jsonb_build_object('total', v_total, 'rows', v_rows);
end $$;

-- Condition « clé primaire = valeurs données », typée par la table elle-même.
create or replace function public.admin_pk_condition(p_meta jsonb)
returns text language sql immutable set search_path = '' as $$
  select format('(%s) = (select %s from jsonb_populate_record(null::public.%I, $1) k)',
                string_agg(format('t.%I', k), ', '), string_agg(format('k.%I', k), ', '), p_meta ->> 'table')
    from jsonb_array_elements_text(p_meta -> 'pk') k;
$$;
revoke execute on function public.admin_pk_condition(jsonb) from public, anon, authenticated;

create or replace function public.admin_update_row(p_table text, p_key jsonb, p_changes jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb;
  v_cols text[];
  v_refused text[];
  v_count integer;
begin
  perform public.assert_admin();
  v_meta := public.admin_table_meta(p_table);
  if jsonb_typeof(p_key) <> 'object' or jsonb_typeof(p_changes) <> 'object' then
    raise exception 'Paramètres invalides' using errcode = '22023';
  end if;
  select array_agg(k) into v_refused from jsonb_object_keys(p_changes) k
   where not exists (select 1 from jsonb_array_elements(v_meta -> 'columns') c
                      where c ->> 'name' = k and (c ->> 'editable')::boolean);
  if v_refused is not null then
    raise exception 'Colonnes non modifiables : %', array_to_string(v_refused, ', ') using errcode = '22023';
  end if;
  select array_agg(k) into v_cols from jsonb_object_keys(p_changes) k;
  if v_cols is null then
    return;
  end if;
  execute format(
    'update public.%I t set (%s) = (select %s from jsonb_populate_record(null::public.%I, $2) c) where %s',
    p_table,
    (select string_agg(format('%I', c), ', ') from unnest(v_cols) c),
    (select string_agg(format('c.%I', c), ', ') from unnest(v_cols) c),
    p_table,
    public.admin_pk_condition(v_meta))
    using p_key, p_changes;
  get diagnostics v_count = row_count;
  if v_count <> 1 then
    raise exception 'Ligne introuvable' using errcode = 'P0002';
  end if;
  perform public.log_audit(null, 'admin_update', p_table, p_key::text, jsonb_build_object('columns', to_jsonb(v_cols)));
end $$;

create or replace function public.admin_delete_row(p_table text, p_key jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_meta jsonb;
  v_count integer;
begin
  perform public.assert_admin();
  v_meta := public.admin_table_meta(p_table);
  if not (v_meta ->> 'can_delete')::boolean then
    raise exception 'Suppression impossible ici pour cette table' using errcode = '22023';
  end if;
  if jsonb_typeof(p_key) <> 'object' then
    raise exception 'Paramètres invalides' using errcode = '22023';
  end if;
  execute format('delete from public.%I t where %s', p_table, public.admin_pk_condition(v_meta)) using p_key;
  get diagnostics v_count = row_count;
  if v_count <> 1 then
    raise exception 'Ligne introuvable' using errcode = 'P0002';
  end if;
  perform public.log_audit(null, 'admin_delete', p_table, p_key::text, '{}'::jsonb);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'admin_users(text, integer, integer)', 'admin_set_password(uuid, text)', 'admin_set_blocked(uuid, boolean)',
    'admin_set_admin(uuid, boolean)', 'admin_delete_user(uuid)', 'admin_tables()',
    'admin_table_rows(text, text, integer, integer)', 'admin_update_row(text, jsonb, jsonb)', 'admin_delete_row(text, jsonb)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Journal d'audit : un administrateur lit aussi les actions d'administration.
drop policy if exists audit_logs_admin_select on public.audit_logs;
create policy audit_logs_admin_select on public.audit_logs for select to authenticated
  using ((select public.is_admin()));

-- -----------------------------------------------------------------------------
-- Fichiers : l'administrateur peut lire et supprimer (suppression d'un compte
-- ou d'un document depuis la console). Jamais d'envoi en son nom.
-- -----------------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'Schéma storage absent : politiques administrateur non créées (environnement de test).';
    return;
  end if;
  drop policy if exists "baby360 admin lecture fichiers" on storage.objects;
  drop policy if exists "baby360 admin suppression fichiers" on storage.objects;
  create policy "baby360 admin lecture fichiers" on storage.objects for select to authenticated
    using (bucket_id in ('medical-documents', 'baby-photos') and (select public.is_admin()));
  create policy "baby360 admin suppression fichiers" on storage.objects for delete to authenticated
    using (bucket_id in ('medical-documents', 'baby-photos') and (select public.is_admin()));
end $$;
