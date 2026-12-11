-- =============================================================================
-- 0018 : foyer à plusieurs membres (papa, maman, autre) et droits on/off par domaine
--
-- * household_members : rôle dans la famille (papa, maman, autre + précision
--   libre, ex. « Grand-mère ») et liste des domaines autorisés.
-- * Les politiques RLS de chaque table vérifient le domaine : un membre sans
--   « santé » ne lit ni n'écrit aucune ligne de santé, même en appelant l'API.
-- * Le créateur du foyer (role = 'owner') a toujours tous les droits.
-- * Jusqu'à 8 membres (invitations en attente comprises).
-- Les membres existants gardent tous leurs droits : rien ne change pour eux.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Colonnes
-- -----------------------------------------------------------------------------
alter table public.household_members
  add column if not exists relation text check (relation in ('papa', 'maman', 'autre')),
  add column if not exists relation_label text check (char_length(trim(relation_label)) between 1 and 40),
  add column if not exists permissions text[] not null
    default array['suivi', 'sante', 'calendrier', 'stocks', 'budget', 'taches', 'gestion']
    check (permissions <@ array['suivi', 'sante', 'calendrier', 'stocks', 'budget', 'taches', 'gestion']);

alter table public.household_invitations
  add column if not exists relation text check (relation in ('papa', 'maman', 'autre')),
  add column if not exists relation_label text check (char_length(trim(relation_label)) between 1 and 40),
  add column if not exists permissions text[] not null
    default array['suivi', 'sante', 'calendrier', 'stocks', 'budget', 'taches']
    check (permissions <@ array['suivi', 'sante', 'calendrier', 'stocks', 'budget', 'taches', 'gestion']);

grant select (relation, relation_label, permissions) on public.household_invitations to authenticated;

-- -----------------------------------------------------------------------------
-- Aide aux politiques : foyers où l'utilisateur a accès à un domaine
-- -----------------------------------------------------------------------------
create or replace function public.my_household_ids_for(p_area text)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select m.household_id from public.household_members m
  where m.user_id = (select auth.uid())
    and not public.is_user_blocked((select auth.uid()))
    and (m.role = 'owner' or p_area = any (m.permissions));
$$;

create or replace function public.can_manage_household(p_household_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.my_household_ids_for('gestion') h where h = p_household_id);
$$;

grant execute on function public.my_household_ids_for(text), public.can_manage_household(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Politiques par domaine
-- -----------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('baby_events', 'suivi'), ('growth_records', 'suivi'),
      ('medical_records', 'sante'), ('medical_documents', 'sante'),
      ('appointments', 'calendrier'), ('reminders', 'calendrier'),
      ('inventories', 'stocks'), ('inventory_movements', 'stocks'), ('shopping_list_items', 'stocks'),
      ('breast_milk_stocks', 'stocks'), ('breast_milk_movements', 'stocks'),
      ('budgets', 'budget'), ('expenses', 'budget'),
      ('family_tasks', 'taches')
    ) as v(t, area)
  loop
    execute format('drop policy if exists %I on public.%I', r.t || '_select_household', r.t);
    execute format('drop policy if exists %I on public.%I', r.t || '_insert_household', r.t);
    execute format('drop policy if exists %I on public.%I', r.t || '_update_household', r.t);
    execute format('drop policy if exists %I on public.%I', r.t || '_delete_household', r.t);
    execute format($f$create policy %I on public.%I for select to authenticated
                      using (household_id in (select public.my_household_ids_for(%L)))$f$, r.t || '_select_household', r.t, r.area);
    execute format($f$create policy %I on public.%I for insert to authenticated
                      with check (household_id in (select public.my_household_ids_for(%L)))$f$, r.t || '_insert_household', r.t, r.area);
    execute format($f$create policy %I on public.%I for update to authenticated
                      using (household_id in (select public.my_household_ids_for(%L)))
                      with check (household_id in (select public.my_household_ids_for(%L)))$f$, r.t || '_update_household', r.t, r.area, r.area);
    execute format($f$create policy %I on public.%I for delete to authenticated
                      using (household_id in (select public.my_household_ids_for(%L)))$f$, r.t || '_delete_household', r.t, r.area);
  end loop;
end $$;

-- Favoris de soins : domaine santé (lecture, ajout, retrait)
drop policy if exists household_care_favorites_select_household on public.household_care_favorites;
drop policy if exists household_care_favorites_insert_household on public.household_care_favorites;
drop policy if exists household_care_favorites_delete_household on public.household_care_favorites;
create policy household_care_favorites_select_household on public.household_care_favorites for select to authenticated
  using (household_id in (select public.my_household_ids_for('sante')));
create policy household_care_favorites_insert_household on public.household_care_favorites for insert to authenticated
  with check (household_id in (select public.my_household_ids_for('sante')));
create policy household_care_favorites_delete_household on public.household_care_favorites for delete to authenticated
  using (household_id in (select public.my_household_ids_for('sante')));

-- Bébés : tout le foyer voit les prénoms ; créer, modifier, supprimer = domaine suivi
drop policy if exists babies_insert_household on public.babies;
drop policy if exists babies_update_household on public.babies;
drop policy if exists babies_delete_household on public.babies;
create policy babies_insert_household on public.babies for insert to authenticated
  with check (household_id in (select public.my_household_ids_for('suivi')));
create policy babies_update_household on public.babies for update to authenticated
  using (household_id in (select public.my_household_ids_for('suivi')))
  with check (household_id in (select public.my_household_ids_for('suivi')));
create policy babies_delete_household on public.babies for delete to authenticated
  using (household_id in (select public.my_household_ids_for('suivi')));

-- Gestion du foyer : nom, invitations, journal
drop policy if exists households_update_owner on public.households;
create policy households_update_manager on public.households for update to authenticated
  using (id in (select public.my_household_ids_for('gestion')))
  with check (id in (select public.my_household_ids_for('gestion')));
drop policy if exists household_invitations_select on public.household_invitations;
create policy household_invitations_select on public.household_invitations for select to authenticated
  using (household_id in (select public.my_household_ids_for('gestion')));
drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (household_id in (select public.my_household_ids_for('gestion')));

-- Fichiers : documents médicaux = santé ; photos des bébés = lecture par tous, écriture = suivi
do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'Schéma storage absent : politiques de fichiers non modifiées (environnement de test).';
    return;
  end if;
  drop policy if exists "baby360 lecture fichiers du foyer" on storage.objects;
  drop policy if exists "baby360 dépôt fichiers du foyer" on storage.objects;
  drop policy if exists "baby360 suppression fichiers du foyer" on storage.objects;
  drop policy if exists "baby360 remplacement fichiers du foyer" on storage.objects;

  create policy "baby360 lecture fichiers du foyer" on storage.objects for select to authenticated
    using ((bucket_id = 'medical-documents' and public.storage_path_household(name) in (select public.my_household_ids_for('sante')))
        or (bucket_id = 'baby-photos' and public.storage_path_household(name) in (select public.my_household_ids())));
  create policy "baby360 dépôt fichiers du foyer" on storage.objects for insert to authenticated
    with check ((bucket_id = 'medical-documents' and public.storage_path_household(name) in (select public.my_household_ids_for('sante')))
             or (bucket_id = 'baby-photos' and public.storage_path_household(name) in (select public.my_household_ids_for('suivi'))));
  create policy "baby360 remplacement fichiers du foyer" on storage.objects for update to authenticated
    using ((bucket_id = 'medical-documents' and public.storage_path_household(name) in (select public.my_household_ids_for('sante')))
        or (bucket_id = 'baby-photos' and public.storage_path_household(name) in (select public.my_household_ids_for('suivi'))))
    with check ((bucket_id = 'medical-documents' and public.storage_path_household(name) in (select public.my_household_ids_for('sante')))
             or (bucket_id = 'baby-photos' and public.storage_path_household(name) in (select public.my_household_ids_for('suivi'))));
  create policy "baby360 suppression fichiers du foyer" on storage.objects for delete to authenticated
    using ((bucket_id = 'medical-documents' and public.storage_path_household(name) in (select public.my_household_ids_for('sante')))
        or (bucket_id = 'baby-photos' and public.storage_path_household(name) in (select public.my_household_ids_for('suivi'))));
end $$;

-- -----------------------------------------------------------------------------
-- Capacité : 8 membres
-- -----------------------------------------------------------------------------
create or replace function public.enforce_household_capacity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.household_id::text));
  if (select count(*) from public.household_members where household_id = new.household_id) >= 8 then
    raise exception 'Le foyer est complet (8 membres au maximum)' using errcode = 'P0001';
  end if;
  return new;
end $$;

-- Valide une liste de domaines (null = valeur par défaut selon le rôle)
create or replace function public.household_default_permissions(p_relation text)
returns text[] language sql immutable set search_path = '' as $$
  select case when p_relation = 'autre'
    then array['suivi', 'calendrier', 'stocks', 'taches']
    else array['suivi', 'sante', 'calendrier', 'stocks', 'budget', 'taches'] end;
$$;

-- -----------------------------------------------------------------------------
-- Invitations avec rôle et droits
-- -----------------------------------------------------------------------------
drop function if exists public.create_household_invitation(text);
create or replace function public.create_household_invitation(
  p_email text,
  p_relation text default null,
  p_relation_label text default null,
  p_permissions text[] default null
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_household_id uuid;
  v_email text := lower(trim(p_email));
  v_label text := nullif(trim(coalesce(p_relation_label, '')), '');
  v_permissions text[];
  v_token text;
  v_invitation_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentification requise' using errcode = '28000';
  end if;
  select household_id into v_household_id from public.household_members where user_id = v_uid;
  if v_household_id is null then
    raise exception 'Aucun foyer' using errcode = 'P0001';
  end if;
  if not public.can_manage_household(v_household_id) then
    raise exception 'Seul un membre qui gère le foyer peut inviter' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Adresse e-mail invalide' using errcode = '22023';
  end if;
  if p_relation is not null and p_relation not in ('papa', 'maman', 'autre') then
    raise exception 'Rôle inconnu' using errcode = '22023';
  end if;
  v_permissions := coalesce(p_permissions, public.household_default_permissions(p_relation));
  if not (v_permissions <@ array['suivi', 'sante', 'calendrier', 'stocks', 'budget', 'taches', 'gestion']) then
    raise exception 'Domaine inconnu' using errcode = '22023';
  end if;
  if 'gestion' = any (v_permissions) and not public.is_household_owner(v_household_id) then
    raise exception 'Seul le créateur du foyer peut confier la gestion du foyer' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.household_members m join auth.users u on u.id = m.user_id
    where m.household_id = v_household_id and lower(u.email) = v_email
  ) then
    raise exception 'Cette personne fait déjà partie du foyer' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_household_id::text));
  -- une invitation encore en attente pour la même adresse est remplacée
  update public.household_invitations set revoked_at = now()
   where household_id = v_household_id and email = v_email and accepted_at is null and revoked_at is null;
  -- les invitations en attente comptent dans la limite de 8 membres
  if (select count(*) from public.household_members where household_id = v_household_id)
     + (select count(*) from public.household_invitations
        where household_id = v_household_id and accepted_at is null and revoked_at is null and expires_at > now()) >= 8 then
    raise exception 'Le foyer est complet (8 membres au maximum, invitations en attente comprises)' using errcode = 'P0001';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.household_invitations (household_id, email, token_hash, invited_by, relation, relation_label, permissions)
  values (v_household_id, v_email, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_uid, p_relation, v_label, v_permissions)
  returning id into v_invitation_id;

  perform public.log_audit(v_household_id, 'invitation.create', 'household_invitations', v_invitation_id::text,
                           jsonb_build_object('email', v_email, 'relation', p_relation, 'permissions', v_permissions));
  return v_token;
end $$;

create or replace function public.accept_household_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_invitation public.household_invitations;
  v_old_household uuid;
begin
  if v_uid is null then
    raise exception 'Authentification requise' using errcode = '28000';
  end if;
  select lower(email) into v_email from auth.users where id = v_uid;

  select * into v_invitation from public.household_invitations
   where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
   for update;
  if not found or v_invitation.accepted_at is not null or v_invitation.revoked_at is not null
     or v_invitation.expires_at < now() then
    raise exception 'Invitation invalide ou expirée' using errcode = 'P0001';
  end if;
  if v_invitation.email <> v_email then
    raise exception 'Cette invitation est destinée à une autre adresse e-mail' using errcode = '42501';
  end if;

  select household_id into v_old_household from public.household_members where user_id = v_uid;
  if v_old_household = v_invitation.household_id then
    raise exception 'Vous faites déjà partie de ce foyer' using errcode = 'P0001';
  end if;
  if v_old_household is not null then
    -- le foyer vide créé à l'inscription est supprimé ; un foyer avec des données est conservé
    if exists (select 1 from public.babies where household_id = v_old_household)
       or (select count(*) from public.household_members where household_id = v_old_household) > 1 then
      raise exception 'Votre foyer actuel contient des données : supprimez-le avant de rejoindre un autre foyer'
        using errcode = 'P0001';
    end if;
    delete from public.households where id = v_old_household;
    delete from public.audit_logs where household_id = v_old_household;
  end if;

  insert into public.household_members (household_id, user_id, role, relation, relation_label, permissions)
    values (v_invitation.household_id, v_uid, 'parent', v_invitation.relation, v_invitation.relation_label, v_invitation.permissions);
  update public.household_invitations set accepted_at = now(), accepted_by = v_uid where id = v_invitation.id;
  perform public.log_audit(v_invitation.household_id, 'invitation.accept', 'household_invitations', v_invitation.id::text);
  return v_invitation.household_id;
end $$;

create or replace function public.revoke_household_invitation(p_invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_household_id uuid;
begin
  select household_id into v_household_id from public.household_invitations where id = p_invitation_id;
  if v_household_id is null or not public.can_manage_household(v_household_id) then
    raise exception 'Invitation introuvable' using errcode = '42501';
  end if;
  update public.household_invitations set revoked_at = now()
   where id = p_invitation_id and accepted_at is null and revoked_at is null;
  perform public.log_audit(v_household_id, 'invitation.revoke', 'household_invitations', p_invitation_id::text);
end $$;

-- Un membre qui gère le foyer retire quelqu'un, ou un membre quitte le foyer.
create or replace function public.remove_household_member(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_household_id uuid;
  v_target_role text;
begin
  if v_uid is null then
    raise exception 'Authentification requise' using errcode = '28000';
  end if;
  select household_id, role into v_household_id, v_target_role
    from public.household_members where user_id = p_user_id;
  if v_household_id is null or not public.is_household_member(v_household_id) then
    raise exception 'Membre introuvable' using errcode = '42501';
  end if;
  if v_target_role = 'owner' then
    raise exception 'Le créateur du foyer ne peut pas être retiré' using errcode = '42501';
  end if;
  if p_user_id <> v_uid and not public.can_manage_household(v_household_id) then
    raise exception 'Seul un membre qui gère le foyer peut retirer quelqu''un' using errcode = '42501';
  end if;
  delete from public.household_members where household_id = v_household_id and user_id = p_user_id;
end $$;

-- -----------------------------------------------------------------------------
-- Modifier un membre : son rôle (soi-même ou gestion), ses droits (gestion)
-- -----------------------------------------------------------------------------
create or replace function public.update_household_member(
  p_user_id uuid,
  p_relation text,
  p_relation_label text,
  p_permissions text[] default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_target public.household_members;
  v_manage boolean;
  v_label text := nullif(trim(coalesce(p_relation_label, '')), '');
  v_perms text[] := case when p_permissions is null then null
                         else array(select distinct a from unnest(p_permissions) as a order by 1) end;
begin
  if v_uid is null then
    raise exception 'Authentification requise' using errcode = '28000';
  end if;
  select * into v_target from public.household_members where user_id = p_user_id;
  if not found or not public.is_household_member(v_target.household_id) then
    raise exception 'Membre introuvable' using errcode = '42501';
  end if;
  v_manage := public.can_manage_household(v_target.household_id);
  if p_user_id <> v_uid and not v_manage then
    raise exception 'Seul un membre qui gère le foyer peut modifier un autre membre' using errcode = '42501';
  end if;
  if p_relation is not null and p_relation not in ('papa', 'maman', 'autre') then
    raise exception 'Rôle inconnu' using errcode = '22023';
  end if;

  if v_perms is not null and v_perms is distinct from array(select a from unnest(v_target.permissions) as a order by 1) then
    if v_target.role = 'owner' then
      raise exception 'Le créateur du foyer garde tous les droits' using errcode = '42501';
    end if;
    if p_user_id = v_uid then
      raise exception 'Vos propres droits sont modifiés par un autre membre qui gère le foyer' using errcode = '42501';
    end if;
    if not v_manage then
      raise exception 'Seul un membre qui gère le foyer peut modifier les droits' using errcode = '42501';
    end if;
    if not (v_perms <@ array['suivi', 'sante', 'calendrier', 'stocks', 'budget', 'taches', 'gestion']) then
      raise exception 'Domaine inconnu' using errcode = '22023';
    end if;
    if ('gestion' = any (v_perms)) <> ('gestion' = any (v_target.permissions))
       and not public.is_household_owner(v_target.household_id) then
      raise exception 'Seul le créateur du foyer peut confier ou retirer la gestion du foyer' using errcode = '42501';
    end if;
  end if;

  update public.household_members
     set relation = p_relation,
         relation_label = case when p_relation = 'autre' then v_label else null end,
         permissions = case when v_perms is null or role = 'owner' then permissions else v_perms end
   where household_id = v_target.household_id and user_id = p_user_id;

  perform public.log_audit(v_target.household_id, 'member.update', 'household_members', p_user_id::text,
                           jsonb_build_object('relation', p_relation, 'permissions', v_perms));
end $$;

grant execute on function
  public.create_household_invitation(text, text, text, text[]),
  public.update_household_member(uuid, text, text, text[])
to authenticated;

-- -----------------------------------------------------------------------------
-- Effacement d'un compte : le foyer passe au membre qui gère le foyer, sinon à
-- papa ou maman, sinon au plus ancien ; il reçoit alors tous les droits.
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
      where household_id = v_household_id and user_id <> p_uid
      order by ('gestion' = any (permissions)) desc, (relation in ('papa', 'maman')) desc nulls last, joined_at
      limit 1;
    if v_other is null then
      delete from public.households where id = v_household_id;   -- cascade : toutes les données
      delete from public.audit_logs where household_id = v_household_id;
    else
      delete from public.household_members where household_id = v_household_id and user_id = p_uid;
      if v_role = 'owner' then   -- après le départ : un seul propriétaire par foyer
        update public.household_members
           set role = 'owner', permissions = array['suivi', 'sante', 'calendrier', 'stocks', 'budget', 'taches', 'gestion']
         where household_id = v_household_id and user_id = v_other;
      end if;
    end if;
  end if;

  delete from auth.users where id = p_uid;   -- cascade : profil, favoris
  return case when v_household_id is null then 'none' when v_other is null then 'household_deleted' else 'left_shared' end;
end $$;
revoke execute on function public.delete_account_internal(uuid) from public, anon, authenticated;
