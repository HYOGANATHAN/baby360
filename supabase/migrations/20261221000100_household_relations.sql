-- =============================================================================
-- 0019 : liste des rôles dans la famille, prénom de la personne invitée
-- Parents (papa, maman, beau-parent), famille (grands-parents, tante, oncle,
-- frère ou sœur, marraine, parrain), garde (nounou, baby-sitter), autres
-- (ami de la famille, autre à préciser). Les rôles déjà enregistrés restent
-- valables ; seuls les droits proposés à l'invitation dépendent du rôle.
-- =============================================================================

create or replace function public.household_relations()
returns text[] language sql immutable set search_path = '' as $$
  select array['papa', 'maman', 'beau_parent', 'grand_mere', 'grand_pere', 'tante', 'oncle', 'frere_soeur', 'marraine', 'parrain', 'nounou', 'baby_sitter', 'ami', 'autre'];
$$;

alter table public.household_members drop constraint if exists household_members_relation_check;
alter table public.household_members add constraint household_members_relation_check
  check (relation in ('papa', 'maman', 'beau_parent', 'grand_mere', 'grand_pere', 'tante', 'oncle', 'frere_soeur', 'marraine', 'parrain', 'nounou', 'baby_sitter', 'ami', 'autre'));
alter table public.household_invitations drop constraint if exists household_invitations_relation_check;
alter table public.household_invitations add constraint household_invitations_relation_check
  check (relation in ('papa', 'maman', 'beau_parent', 'grand_mere', 'grand_pere', 'tante', 'oncle', 'frere_soeur', 'marraine', 'parrain', 'nounou', 'baby_sitter', 'ami', 'autre'));

-- Prénom saisi à l'invitation (affiché tant qu'elle est en attente)
alter table public.household_invitations
  add column if not exists first_name text check (char_length(trim(first_name)) between 1 and 40);
grant select (first_name) on public.household_invitations to authenticated;

-- Droits proposés : les parents (et beaux-parents) ont tout sauf la gestion ;
-- les autres proches ni la santé ni le budget (modifiable par interrupteur).
create or replace function public.household_default_permissions(p_relation text)
returns text[] language sql immutable set search_path = '' as $$
  select case when p_relation is null or p_relation in ('papa', 'maman', 'beau_parent')
    then array['suivi', 'sante', 'calendrier', 'stocks', 'budget', 'taches']
    else array['suivi', 'calendrier', 'stocks', 'taches'] end;
$$;

drop function if exists public.create_household_invitation(text, text, text, text[]);
create or replace function public.create_household_invitation(
  p_email text,
  p_relation text default null,
  p_relation_label text default null,
  p_permissions text[] default null,
  p_first_name text default null
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_household_id uuid;
  v_email text := lower(trim(p_email));
  v_label text := nullif(trim(coalesce(p_relation_label, '')), '');
  v_first_name text := nullif(trim(coalesce(p_first_name, '')), '');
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
  if p_relation is not null and not (p_relation = any (public.household_relations())) then
    raise exception 'Rôle inconnu' using errcode = '22023';
  end if;
  if char_length(v_first_name) > 40 then
    raise exception 'Prénom trop long' using errcode = '22023';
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
  insert into public.household_invitations (household_id, email, token_hash, invited_by, relation, relation_label, permissions, first_name)
  values (v_household_id, v_email, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_uid, p_relation, v_label, v_permissions, v_first_name)
  returning id into v_invitation_id;

  perform public.log_audit(v_household_id, 'invitation.create', 'household_invitations', v_invitation_id::text,
                           jsonb_build_object('email', v_email, 'relation', p_relation, 'permissions', v_permissions));
  return v_token;
end $$;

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
  if p_relation is not null and not (p_relation = any (public.household_relations())) then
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
  public.create_household_invitation(text, text, text, text[], text),
  public.update_household_member(uuid, text, text, text[])
to authenticated;
