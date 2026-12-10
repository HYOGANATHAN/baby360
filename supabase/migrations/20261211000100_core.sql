-- =============================================================================
-- Baby 360 — 0001 · Noyau : profils, foyers, membres, invitations, audit
-- Principe : un utilisateur appartient à un seul foyer (MVP), deux parents max.
-- Toutes les écritures sensibles passent par des fonctions SECURITY DEFINER
-- qui vérifient l'appelant ; les tables sont protégées par RLS (migration 0006).
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Fonctions utilitaires de colonnes
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- created_by est imposé par le serveur (jamais celui envoyé par le client)
-- et ne peut plus changer ensuite.
create or replace function public.set_created_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.created_by := auth.uid();
    end if;
    new.created_at := now();
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Profils (1-1 avec auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null default '' check (char_length(display_name) <= 60),
  avatar_color  text not null default '#87B5A2' check (avatar_color ~ '^#[0-9A-Fa-f]{6}$'),
  is_admin      boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on column public.profiles.is_admin is 'Rôle administrateur du catalogue. Modifiable uniquement par service_role / SQL.';

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Foyers et membres
-- -----------------------------------------------------------------------------
create table public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(trim(name)) between 1 and 80),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger households_created_by before insert or update on public.households
  for each row execute function public.set_created_by();
create trigger households_updated_at before update on public.households
  for each row execute function public.set_updated_at();

create table public.household_members (
  household_id  uuid not null references public.households (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  role          text not null default 'parent' check (role in ('owner', 'parent')),
  joined_at     timestamptz not null default now(),
  primary key (household_id, user_id),
  constraint household_members_one_household_per_user unique (user_id)
);
create unique index household_members_one_owner on public.household_members (household_id) where role = 'owner';

-- Deux parents maximum par foyer (offre gratuite du MVP).
create or replace function public.enforce_household_capacity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.household_id::text));
  if (select count(*) from public.household_members where household_id = new.household_id) >= 2 then
    raise exception 'Un foyer compte au maximum deux parents' using errcode = 'P0001';
  end if;
  return new;
end $$;

create trigger household_members_capacity before insert on public.household_members
  for each row execute function public.enforce_household_capacity();

-- -----------------------------------------------------------------------------
-- Invitations (jeton à usage unique, seul son empreinte SHA-256 est stockée)
-- -----------------------------------------------------------------------------
create table public.household_invitations (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households (id) on delete cascade,
  email         text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  token_hash    text not null unique,
  invited_by    uuid references public.profiles (id) on delete set null,
  expires_at    timestamptz not null default (now() + interval '7 days'),
  accepted_at   timestamptz,
  accepted_by   uuid references public.profiles (id) on delete set null,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now()
);
create unique index household_invitations_one_pending
  on public.household_invitations (household_id, email)
  where accepted_at is null and revoked_at is null;

-- -----------------------------------------------------------------------------
-- Journal d'audit (lecture par le foyer, écriture uniquement par le serveur)
-- Pas de clé étrangère vers households : le journal doit survivre aux
-- suppressions en cascade ; il est purgé explicitement à l'effacement du foyer.
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id            bigint generated always as identity primary key,
  household_id  uuid,
  actor_id      uuid,
  action        text not null,
  entity        text not null,
  entity_id     text,
  details       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);
create index audit_logs_household_created on public.audit_logs (household_id, created_at desc);

create or replace function public.log_audit(
  p_household_id uuid, p_action text, p_entity text, p_entity_id text, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (household_id, actor_id, action, entity, entity_id, details)
  values (p_household_id, auth.uid(), p_action, p_entity, p_entity_id, coalesce(p_details, '{}'::jsonb));
$$;

-- Trigger générique : journalise les modifications et suppressions
-- (l'ancienne version de la ligne est conservée = historique).
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into public.audit_logs (household_id, actor_id, action, entity, entity_id, details)
  values (
    nullif(v_row ->> 'household_id', '')::uuid,
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'user_id'),
    case when tg_op in ('UPDATE', 'DELETE') then jsonb_build_object('old', to_jsonb(old)) else '{}'::jsonb end
  );
  return null;
end $$;

create trigger household_members_audit after insert or delete on public.household_members
  for each row execute function public.audit_row_change();

-- -----------------------------------------------------------------------------
-- Fonctions d'aide aux politiques RLS
-- SECURITY DEFINER pour éviter la récursion RLS sur household_members.
-- -----------------------------------------------------------------------------
create or replace function public.my_household_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select m.household_id from public.household_members m where m.user_id = (select auth.uid());
$$;

create or replace function public.is_household_member(p_household_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = p_household_id and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_household_owner(p_household_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = p_household_id and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = (select auth.uid())), false);
$$;

create or replace function public.current_household_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select m.household_id from public.household_members m where m.user_id = (select auth.uid());
$$;

-- -----------------------------------------------------------------------------
-- Inscription : profil + foyer créés automatiquement
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_household_id uuid;
  v_name text := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1), ''), 60);
begin
  insert into public.profiles (id, display_name) values (new.id, v_name);
  insert into public.households (name, created_by) values ('Mon foyer', new.id) returning id into v_household_id;
  insert into public.household_members (household_id, user_id, role) values (v_household_id, new.id, 'owner');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Recrée un foyer pour un utilisateur qui n'en a plus (ex. accès révoqué).
create or replace function public.ensure_household(p_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_household_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentification requise' using errcode = '28000';
  end if;
  select household_id into v_household_id from public.household_members where user_id = v_uid;
  if v_household_id is not null then
    return v_household_id;
  end if;
  insert into public.households (name, created_by)
    values (left(coalesce(nullif(trim(p_name), ''), 'Mon foyer'), 80), v_uid)
    returning id into v_household_id;
  insert into public.household_members (household_id, user_id, role) values (v_household_id, v_uid, 'owner');
  return v_household_id;
end $$;

-- -----------------------------------------------------------------------------
-- Invitations : création, acceptation, révocation, retrait d'un membre
-- -----------------------------------------------------------------------------
create or replace function public.create_household_invitation(p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_household_id uuid;
  v_email text := lower(trim(p_email));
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
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Adresse e-mail invalide' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.household_members m join auth.users u on u.id = m.user_id
    where m.household_id = v_household_id and lower(u.email) = v_email
  ) then
    raise exception 'Cette personne fait déjà partie du foyer' using errcode = 'P0001';
  end if;
  -- les invitations en attente comptent dans la limite de deux parents
  if (select count(*) from public.household_members where household_id = v_household_id)
     + (select count(*) from public.household_invitations
        where household_id = v_household_id and accepted_at is null and revoked_at is null and expires_at > now()) >= 2 then
    raise exception 'Le foyer compte déjà deux parents (ou une invitation en attente)' using errcode = 'P0001';
  end if;

  -- une invitation expirée pour la même adresse est révoquée pour libérer l'index unique
  update public.household_invitations set revoked_at = now()
   where household_id = v_household_id and email = v_email and accepted_at is null and revoked_at is null;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.household_invitations (household_id, email, token_hash, invited_by)
  values (v_household_id, v_email, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_uid)
  returning id into v_invitation_id;

  perform public.log_audit(v_household_id, 'invitation.create', 'household_invitations', v_invitation_id::text,
                           jsonb_build_object('email', v_email));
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

  insert into public.household_members (household_id, user_id, role)
    values (v_invitation.household_id, v_uid, 'parent');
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
  if v_household_id is null or not public.is_household_member(v_household_id) then
    raise exception 'Invitation introuvable' using errcode = '42501';
  end if;
  update public.household_invitations set revoked_at = now()
   where id = p_invitation_id and accepted_at is null and revoked_at is null;
  perform public.log_audit(v_household_id, 'invitation.revoke', 'household_invitations', p_invitation_id::text);
end $$;

-- Le propriétaire retire l'autre parent, ou un parent quitte le foyer.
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
    raise exception 'Le propriétaire du foyer ne peut pas être retiré' using errcode = '42501';
  end if;
  if p_user_id <> v_uid and not public.is_household_owner(v_household_id) then
    raise exception 'Seul le propriétaire peut retirer un parent' using errcode = '42501';
  end if;
  delete from public.household_members where household_id = v_household_id and user_id = p_user_id;
end $$;
