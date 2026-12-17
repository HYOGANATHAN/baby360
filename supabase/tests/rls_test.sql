-- =============================================================================
-- Baby 360 — tests de sécurité et de règles métier (PostgreSQL + RLS)
-- Lancement : npm run test:db  (voir scripts/test-db.ps1)
-- Tout se déroule dans une transaction annulée à la fin.
-- Utilisateurs fictifs uniquement (domaine exemple.test).
-- =============================================================================
\set ON_ERROR_STOP on
\set QUIET on
begin;

create schema if not exists tests;
grant usage on schema tests to authenticated, anon;

-- Exécute une requête et exige qu'elle échoue avec l'un des codes attendus.
create or replace function tests.expect_error(p_label text, p_sql text, p_codes text[])
returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlstate = any (p_codes) then
      raise notice 'OK  %', p_label;
      return;
    end if;
    raise exception 'ÉCHEC % : code % inattendu (%)', p_label, sqlstate, sqlerrm;
  end;
  raise exception 'ÉCHEC % : aucune erreur levée', p_label;
end $$;

create or replace function tests.expect(p_label text, p_condition boolean)
returns void language plpgsql as $$
begin
  if p_condition is distinct from true then
    raise exception 'ÉCHEC %', p_label;
  end if;
  raise notice 'OK  %', p_label;
end $$;
grant execute on all functions in schema tests to authenticated, anon;

create or replace function tests.login(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_uid::text, true),
         set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
$$;
grant execute on function tests.login(uuid) to authenticated, anon;

-- -----------------------------------------------------------------------------
-- Comptes fictifs : A (Camille) et B (Alex) partageront un foyer, C est un
-- autre foyer, D est administrateur du catalogue.
-- -----------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'camille@exemple.test', '{"display_name":"Camille"}', 'authenticated', 'authenticated'),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'alex@exemple.test',    '{"display_name":"Alex"}',    'authenticated', 'authenticated'),
  ('cccccccc-0000-4000-8000-000000000003', 'autre@exemple.test',   '{}',                         'authenticated', 'authenticated'),
  ('dddddddd-0000-4000-8000-000000000004', 'admin@exemple.test',   '{}',                         'authenticated', 'authenticated');
update public.profiles set is_admin = true where id = 'dddddddd-0000-4000-8000-000000000004';

select tests.expect('inscription : un profil, un foyer et un rôle propriétaire par compte',
  (select count(*) from public.profiles) = 4
  and (select count(*) from public.households) = 4
  and (select count(*) from public.household_members where role = 'owner') = 4);

create temp table ctx as
select (select household_id from public.household_members where user_id = 'aaaaaaaa-0000-4000-8000-000000000001') as ha,
       (select household_id from public.household_members where user_id = 'cccccccc-0000-4000-8000-000000000003') as hc;
grant select on ctx to authenticated, anon;

-- -----------------------------------------------------------------------------
-- Parent A : profil bébé et activités
-- -----------------------------------------------------------------------------
set role authenticated;
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');

insert into public.babies (id, household_id, first_name, birth_date, birth_weight_kg, birth_length_cm)
select 'b0000000-0000-4000-8000-0000000000b1', ha, 'Lou', current_date - 74, 3.42, 50 from ctx;
select tests.expect('profil bébé créé et lisible par son foyer', (select count(*) from public.babies) = 1);
select tests.expect('created_by imposé par le serveur',
  (select created_by from public.babies) = 'aaaaaaaa-0000-4000-8000-000000000001');
update public.babies set feed_interval_min = 180, diaper_interval_min = null;
select tests.expect('rythme réglé par bébé enregistré (repas toutes les 3 h, changes en automatique)',
  (select feed_interval_min = 180 and diaper_interval_min is null from public.babies));
select tests.expect_error('rythme hors bornes refusé (moins d''1 h)',
  'update public.babies set feed_interval_min = 30', array['23514']);
update public.babies set feed_interval_min = null;

select tests.expect_error('bébé rattaché à un autre foyer refusé',
  format($q$insert into public.babies (household_id, first_name, birth_date) values (%L, 'Intrus', current_date)$q$,
         (select hc from ctx)), array['42501']);
select tests.expect_error('date de naissance future refusée',
  format($q$insert into public.babies (household_id, first_name, birth_date) values (%L, 'Futur', current_date + 10)$q$,
         (select ha from ctx)), array['23514']);

insert into public.baby_events (id, household_id, baby_id, type, started_at, data, client_id)
select 'e0000000-0000-4000-8000-000000000001', ha, 'b0000000-0000-4000-8000-0000000000b1', 'bottle', now() - interval '1 hour',
       '{"volume_ml":150,"milk_type":"formula"}', 'c1000000-0000-4000-8000-000000000001' from ctx;
insert into public.baby_events (household_id, baby_id, type, started_at, ended_at, data)
select ha, 'b0000000-0000-4000-8000-0000000000b1', 'sleep', now() - interval '3 hours', now() - interval '2 hours', '{"kind":"nap"}' from ctx;
select tests.expect('activités enregistrées', (select count(*) from public.baby_events) = 2);

select tests.expect_error('biberon de 900 ml refusé',
  format($q$insert into public.baby_events (household_id, baby_id, type, started_at, data)
            values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'bottle', now(), '{"volume_ml":900}')$q$, (select ha from ctx)),
  array['23514']);
-- Chronomètre de biberon : en cours sans quantité ni fin, un seul à la fois ; terminé = quantité obligatoire
insert into public.baby_events (id, household_id, baby_id, type, started_at, data)
select 'e0000000-0000-4000-8000-0000000000f1', ha, 'b0000000-0000-4000-8000-0000000000b1', 'bottle', now() - interval '5 minutes', '{}' from ctx;
select tests.expect('biberon chronométré en cours accepté sans quantité',
  exists (select 1 from public.baby_events where id = 'e0000000-0000-4000-8000-0000000000f1'));
select tests.expect_error('second biberon en cours refusé',
  format($q$insert into public.baby_events (household_id, baby_id, type, started_at, data)
            values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'bottle', now(), '{}')$q$, (select ha from ctx)),
  array['23505']);
select tests.expect_error('biberon terminé sans quantité refusé',
  $q$update public.baby_events set ended_at = now() where id = 'e0000000-0000-4000-8000-0000000000f1'$q$,
  array['23514']);
delete from public.baby_events where id = 'e0000000-0000-4000-8000-0000000000f1';
select tests.expect_error('sommeil de 20 h refusé',
  format($q$insert into public.baby_events (household_id, baby_id, type, started_at, ended_at, data)
            values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'sleep', now() - interval '20 hours', now(), '{}')$q$, (select ha from ctx)),
  array['23514']);
select tests.expect_error('type de couche inconnu refusé',
  format($q$insert into public.baby_events (household_id, baby_id, type, started_at, data)
            values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'diaper', now(), '{"kind":"x"}')$q$, (select ha from ctx)),
  array['23514']);
insert into public.baby_events (household_id, baby_id, type, started_at, data, photo_path)
select ha, 'b0000000-0000-4000-8000-0000000000b1', 'diaper', now() - interval '30 minutes', '{"kind":"dirty"}',
       ha::text || '/d0000000-0000-4000-8000-000000000001.jpg' from ctx;
select tests.expect('couche avec photo du foyer acceptée',
  (select count(*) from public.baby_events where photo_path is not null) = 1);
delete from public.baby_events where photo_path is not null;
select tests.expect_error('photo de couche rangée dans un autre foyer refusée',
  format($q$insert into public.baby_events (household_id, baby_id, type, started_at, data, photo_path)
            values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'diaper', now(), '{"kind":"wet"}', %L)$q$,
         (select ha from ctx), (select hc::text || '/d0000000-0000-4000-8000-000000000002.jpg' from ctx)),
  array['23514']);
select tests.expect_error('photo sur une autre activité qu''une couche refusée',
  format($q$insert into public.baby_events (household_id, baby_id, type, started_at, data, photo_path)
            values (%1$L, 'b0000000-0000-4000-8000-0000000000b1', 'bottle', now(), '{"volume_ml":90}', %1$L || '/d0000000-0000-4000-8000-000000000003.jpg')$q$,
         (select ha from ctx)),
  array['23514']);
select tests.expect_error('saisie rejouée (même client_id) non dupliquée',
  format($q$insert into public.baby_events (household_id, baby_id, type, started_at, data, client_id)
            values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'bottle', now(), '{"volume_ml":90}', 'c1000000-0000-4000-8000-000000000001')$q$,
         (select ha from ctx)), array['23505']);
select tests.expect_error('deux chronomètres de sommeil simultanés refusés',
  format($q$insert into public.baby_events (household_id, baby_id, type, started_at, data) values
            (%1$L, 'b0000000-0000-4000-8000-0000000000b1', 'sleep', now(), '{"kind":"nap"}'),
            (%1$L, 'b0000000-0000-4000-8000-0000000000b1', 'sleep', now(), '{"kind":"nap"}')$q$, (select ha from ctx)),
  array['23505']);

-- Traitement (vitamine D matin et soir) et dates d'une boîte de lait en poudre
insert into public.treatments (id, household_id, baby_id, name, dose, starts_on, morning, evening)
select 'a1000000-0000-4000-8000-000000000001', ha, 'b0000000-0000-4000-8000-0000000000b1', 'Vitamine D', '1 goutte', current_date, 1, 1 from ctx;
select tests.expect('traitement enregistré, heures par défaut 8 h, 12 h, 19 h',
  (select morning_at = '08:00' and noon_at = '12:00' and evening_at = '19:00' and created_by = 'aaaaaaaa-0000-4000-8000-000000000001'
     from public.treatments));
select tests.expect_error('traitement sans aucune prise refusé',
  format($q$insert into public.treatments (household_id, baby_id, name, starts_on) values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'Fer', current_date)$q$,
         (select ha from ctx)), array['23514']);
select tests.expect_error('traitement qui finit avant de commencer refusé',
  format($q$insert into public.treatments (household_id, baby_id, name, starts_on, ends_on, morning)
            values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'Fer', current_date, current_date - 1, 1)$q$, (select ha from ctx)), array['23514']);
insert into public.inventories (household_id, name, category, unit, expires_on, opened_on)
select ha, 'Lait 1er âge', 'formula', 'boîtes', current_date + 60, current_date - 3 from ctx;
select tests.expect('dates de la boîte lisibles dans les niveaux de stock',
  (select expires_on = current_date + 60 and opened_on = current_date - 3 from public.inventory_levels where name = 'Lait 1er âge'));

-- -----------------------------------------------------------------------------
-- Isolation : le foyer C ne voit ni ne modifie rien du foyer A
-- -----------------------------------------------------------------------------
select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect('foyer C : aucun traitement ni stock du foyer A visible',
  (select count(*) from public.treatments) = 0 and (select count(*) from public.inventories) = 0);
update public.treatments set name = 'Piraté';
select tests.expect_error('foyer C : traitement dans le foyer A refusé',
  format($q$insert into public.treatments (household_id, baby_id, name, starts_on, morning)
            values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'Intrus', current_date, 1)$q$, (select ha from ctx)), array['42501']);
select tests.expect('foyer C : aucun bébé ni activité du foyer A visible',
  (select count(*) from public.babies) = 0 and (select count(*) from public.baby_events) = 0
  and (select count(*) from public.households) = 1 and (select count(*) from public.profiles) = 1);
update public.babies set first_name = 'Piraté';
delete from public.baby_events;
select tests.expect_error('foyer C : insertion dans le foyer A refusée',
  format($q$insert into public.baby_events (household_id, baby_id, type, started_at, data)
            values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'bath', now(), '{}')$q$, (select ha from ctx)),
  array['42501']);
select tests.expect_error('foyer C : rattacher une activité au bébé du foyer A via son propre foyer refusé',
  format($q$insert into public.baby_events (household_id, baby_id, type, started_at, data)
            values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'bath', now(), '{}')$q$, (select hc from ctx)),
  array['23503']);
select tests.expect('foyer C : aucun journal du foyer A visible',
  (select count(*) from public.audit_logs where household_id = (select ha from ctx)) = 0);

select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect('foyer A intact après les tentatives du foyer C',
  (select first_name from public.babies) = 'Lou' and (select count(*) from public.baby_events) = 2);

-- -----------------------------------------------------------------------------
-- Invitation du deuxième parent
-- -----------------------------------------------------------------------------
create temp table invit as select public.create_household_invitation('ALEX@exemple.test') as token;
select tests.expect('invitation créée (jeton en clair renvoyé une seule fois)', (select length(token) from invit) = 64);
select tests.expect_error('le hash du jeton n''est pas lisible',
  'select token_hash from public.household_invitations', array['42501']);
select tests.expect_error('invitation : domaine inconnu refusé',
  $q$select public.create_household_invitation('x@exemple.test', 'autre', null, array['admin'])$q$, array['22023']);
select tests.expect_error('invitation : rôle inconnu refusé',
  $q$select public.create_household_invitation('x@exemple.test', 'tonton', null, null)$q$, array['22023']);

select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect_error('invitation utilisée par une autre adresse refusée',
  format('select public.accept_household_invitation(%L)', (select token from invit)), array['42501']);
select tests.expect_error('jeton inventé refusé',
  $q$select public.accept_household_invitation('0000')$q$, array['P0001']);

select tests.login('bbbbbbbb-0000-4000-8000-000000000002');
select public.accept_household_invitation((select token from invit));
select tests.expect('parent B : rejoint le foyer A et partage les mêmes données',
  (select count(*) from public.babies) = 1 and (select count(*) from public.baby_events) = 2
  and (select count(*) from public.household_members) = 2 and (select count(*) from public.profiles) = 2);
select tests.expect_error('invitation déjà utilisée refusée',
  format('select public.accept_household_invitation(%L)', (select token from invit)), array['P0001']);

update public.profiles set display_name = 'Alex B.' where id = 'bbbbbbbb-0000-4000-8000-000000000002';
select tests.expect_error('un parent ne peut pas se donner le rôle administrateur',
  $q$update public.profiles set is_admin = true where id = 'bbbbbbbb-0000-4000-8000-000000000002'$q$, array['42501']);
select tests.expect_error('un parent ne peut pas s''ajouter directement à un foyer',
  format($q$insert into public.household_members (household_id, user_id) values (%L, 'bbbbbbbb-0000-4000-8000-000000000002')$q$,
         (select hc from ctx)), array['42501']);
select tests.expect_error('un parent (non propriétaire) ne peut pas retirer le propriétaire',
  $q$select public.remove_household_member('aaaaaaaa-0000-4000-8000-000000000001')$q$, array['42501']);

-- -----------------------------------------------------------------------------
-- Rôles (papa, maman, autre) et droits on/off par domaine
-- -----------------------------------------------------------------------------
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select public.update_household_member('aaaaaaaa-0000-4000-8000-000000000001', 'maman', null, null);
insert into public.medical_records (household_id, baby_id, kind, title)
  values ((select ha from ctx), 'b0000000-0000-4000-8000-0000000000b1', 'note', 'Note de test');
insert into public.appointments (household_id, title, kind, starts_at)
  values ((select ha from ctx), 'Rendez-vous test', 'other', now() + interval '1 day');
select public.update_household_member('bbbbbbbb-0000-4000-8000-000000000002', 'autre', '  Grand-mère ', array['suivi', 'calendrier']);
select tests.expect('rôles : maman pour A, « Grand-mère » (autre) pour B, droits enregistrés',
  (select relation from public.household_members where user_id = 'aaaaaaaa-0000-4000-8000-000000000001') = 'maman'
  and (select relation_label = 'Grand-mère' and permissions = array['calendrier', 'suivi']
         from public.household_members where user_id = 'bbbbbbbb-0000-4000-8000-000000000002'));
select tests.expect_error('le créateur du foyer garde tous ses droits',
  $q$select public.update_household_member('aaaaaaaa-0000-4000-8000-000000000001', 'maman', null, array['suivi'])$q$, array['42501']);

-- capacité : 8 membres, invitations en attente comprises (2 membres + 6 invitations)
select public.create_household_invitation(format('invite%s@exemple.test', i), 'autre', null, null) from generate_series(1, 6) as i;
select tests.expect_error('foyer complet : 9e personne refusée',
  $q$select public.create_household_invitation('invite7@exemple.test')$q$, array['P0001']);
select tests.expect('invitation : rôle et droits par défaut d''« autre » (sans santé ni budget)',
  (select relation = 'autre' and permissions = array['suivi', 'calendrier', 'stocks', 'taches']
     from public.household_invitations where email = 'invite1@exemple.test'));
select tests.expect('rôles : nounou et grand-père sans santé ni budget ; beau-parent avec la santé',
  public.household_default_permissions('nounou') = array['suivi', 'calendrier', 'stocks', 'taches']
  and public.household_default_permissions('grand_pere') = array['suivi', 'calendrier', 'stocks', 'taches']
  and 'sante' = any (public.household_default_permissions('beau_parent')));
select public.revoke_household_invitation(id) from public.household_invitations where accepted_at is null and revoked_at is null;
select public.create_household_invitation('nounou@exemple.test', 'nounou', null, null, '  Sophie ');
select tests.expect('invitation d''une nounou : prénom, rôle et droits par défaut enregistrés',
  (select relation = 'nounou' and first_name = 'Sophie' and not ('sante' = any (permissions))
         from public.household_invitations where email = 'nounou@exemple.test' and revoked_at is null));
select public.revoke_household_invitation(id) from public.household_invitations where accepted_at is null and revoked_at is null;
select tests.expect_error('invitation : prénom trop long refusé',
  format('select public.create_household_invitation(%L, %L, null, null, %L)', 'long@exemple.test', 'tante', repeat('a', 41)), array['22023']);
select tests.expect_error('rôle hors liste refusé par la table',
  $q$update public.household_members set relation = 'cousin' where user_id = 'aaaaaaaa-0000-4000-8000-000000000001'$q$, array['42501', '23514']);

select tests.login('bbbbbbbb-0000-4000-8000-000000000002');
select tests.expect('sans « santé » : aucune ligne de santé visible, le bébé et le suivi restent visibles',
  (select count(*) from public.medical_records) = 0 and (select count(*) from public.babies) = 1
  and (select count(*) from public.baby_events) = 2 and (select count(*) from public.appointments) = 1);
select tests.expect_error('sans « santé » : ajout au dossier de santé refusé',
  format($q$insert into public.medical_records (household_id, baby_id, kind, title)
            values (%L, 'b0000000-0000-4000-8000-0000000000b1', 'note', 'Intrusion')$q$, (select ha from ctx)),
  array['42501']);
update public.medical_records set title = 'Modifié' where household_id = (select ha from ctx);
delete from public.medical_records where household_id = (select ha from ctx);
select tests.expect('sans « stocks » ni « tâches » : rien de visible',
  (select count(*) from public.inventories) = 0 and (select count(*) from public.family_tasks) = 0);
select tests.expect('sans « gestion » : journal et invitations invisibles',
  (select count(*) from public.audit_logs) = 0 and (select count(*) from public.household_invitations) = 0);
select tests.expect_error('sans « gestion » : inviter refusé',
  $q$select public.create_household_invitation('y@exemple.test')$q$, array['42501']);
select tests.expect_error('sans « gestion » : modifier les droits d''un autre refusé',
  $q$select public.update_household_member('aaaaaaaa-0000-4000-8000-000000000001', 'maman', null, null)$q$, array['42501']);
select tests.expect_error('personne ne s''attribue ses propres droits',
  $q$select public.update_household_member('bbbbbbbb-0000-4000-8000-000000000002', 'autre', 'Grand-mère', array['suivi', 'sante'])$q$, array['42501']);
select public.update_household_member('bbbbbbbb-0000-4000-8000-000000000002', 'papa', null, null);
select tests.expect('chacun précise son propre rôle (sans toucher à ses droits)',
  (select relation = 'papa' and relation_label is null and permissions = array['calendrier', 'suivi']
     from public.household_members where user_id = 'bbbbbbbb-0000-4000-8000-000000000002'));
update public.households set name = 'Piraté' where id = (select ha from ctx);

select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect('santé intacte, nom du foyer inchangé après les tentatives sans droit',
  (select title from public.medical_records) = 'Note de test' and (select name from public.households) <> 'Piraté');
delete from public.medical_records;
delete from public.appointments;
-- B retrouve la gestion (confiée par le créateur) : il ne peut pas la confier lui-même
select public.update_household_member('bbbbbbbb-0000-4000-8000-000000000002', 'papa', null,
  array['suivi', 'sante', 'calendrier', 'stocks', 'budget', 'taches', 'gestion']);
select tests.login('bbbbbbbb-0000-4000-8000-000000000002');
select tests.expect_error('gestion : inviter avec « gestion » réservé au créateur',
  $q$select public.create_household_invitation('z@exemple.test', 'autre', null, array['gestion'])$q$, array['42501']);
select tests.expect('avec « gestion » : le journal du foyer redevient visible',
  (select count(*) from public.audit_logs) > 0);

-- -----------------------------------------------------------------------------
-- Stocks : déduction unique par change, correction à la modification / suppression
-- -----------------------------------------------------------------------------
insert into public.inventories (id, household_id, name, category, unit, size_label)
select 'f0000000-0000-4000-8000-000000000001', ha, 'Couches taille 3', 'diapers', 'couches', 'T3' from ctx;
insert into public.inventory_movements (household_id, inventory_id, kind, quantity)
select ha, 'f0000000-0000-4000-8000-000000000001', 'initial', 10 from ctx;
insert into public.baby_events (id, household_id, baby_id, type, started_at, data)
select 'e0000000-0000-4000-8000-0000000000d1', ha, 'b0000000-0000-4000-8000-0000000000b1', 'diaper', now() - interval '10 minutes', '{"kind":"mixed"}' from ctx;
insert into public.inventory_movements (household_id, inventory_id, kind, quantity, baby_event_id, occurred_at)
select ha, 'f0000000-0000-4000-8000-000000000001', 'consumption', -1, 'e0000000-0000-4000-8000-0000000000d1', now() - interval '10 minutes' from ctx;
select tests.expect('stock après un change : 9',
  (select remaining from public.inventory_levels where inventory_id = 'f0000000-0000-4000-8000-000000000001') = 9);
select tests.expect_error('même change déduit deux fois refusé',
  format($q$insert into public.inventory_movements (household_id, inventory_id, kind, quantity, baby_event_id)
            values (%L, 'f0000000-0000-4000-8000-000000000001', 'consumption', -1, 'e0000000-0000-4000-8000-0000000000d1')$q$,
         (select ha from ctx)), array['23505']);
select tests.expect_error('consommation positive refusée',
  format($q$insert into public.inventory_movements (household_id, inventory_id, kind, quantity)
            values (%L, 'f0000000-0000-4000-8000-000000000001', 'consumption', 5)$q$, (select ha from ctx)), array['23514']);

update public.baby_events set started_at = now() - interval '5 minutes' where id = 'e0000000-0000-4000-8000-0000000000d1';
select tests.expect('modification du change : la date du mouvement suit',
  (select abs(extract(epoch from (m.occurred_at - e.started_at))) < 1
     from public.inventory_movements m join public.baby_events e on e.id = m.baby_event_id));
delete from public.baby_events where id = 'e0000000-0000-4000-8000-0000000000d1';
select tests.expect('suppression du change : stock corrigé à 10',
  (select remaining from public.inventory_levels where inventory_id = 'f0000000-0000-4000-8000-000000000001') = 10);
select tests.expect('suppression journalisée avec l''ancienne valeur (historique)',
  exists (select 1 from public.audit_logs where entity = 'baby_events' and action = 'delete'
          and entity_id = 'e0000000-0000-4000-8000-0000000000d1' and details ? 'old'));

-- Déduction automatique (migration 0009) : un stock suivi par foyer
update public.inventories set deduct_on_diaper_change = true where id = 'f0000000-0000-4000-8000-000000000001';
insert into public.baby_events (id, household_id, baby_id, type, started_at, data)
select 'e0000000-0000-4000-8000-0000000000d2', ha, 'b0000000-0000-4000-8000-0000000000b1', 'diaper', now() - interval '2 minutes', '{"kind":"wet"}' from ctx;
select tests.expect('change enregistré : stock déduit automatiquement (9)',
  (select remaining from public.inventory_levels where inventory_id = 'f0000000-0000-4000-8000-000000000001') = 9);
insert into public.baby_events (id, household_id, baby_id, type, started_at, data)
select 'e0000000-0000-4000-8000-0000000000d3', ha, 'b0000000-0000-4000-8000-0000000000b1', 'bath', now() - interval '1 minute', '{}' from ctx;
select tests.expect('un bain ne déduit rien',
  (select remaining from public.inventory_levels where inventory_id = 'f0000000-0000-4000-8000-000000000001') = 9);
update public.baby_events set type = 'diaper', data = '{"kind":"dirty"}' where id = 'e0000000-0000-4000-8000-0000000000d3';
select tests.expect('activité devenue un change : déduite une fois (8)',
  (select remaining from public.inventory_levels where inventory_id = 'f0000000-0000-4000-8000-000000000001') = 8);
select tests.expect_error('un seul stock déduit automatiquement par foyer',
  format($q$insert into public.inventories (household_id, name, category, unit, deduct_on_diaper_change)
            values (%L, 'Autres couches', 'diapers', 'couches', true)$q$, (select ha from ctx)), array['23505']);
select tests.expect_error('déduction automatique réservée aux couches',
  format($q$insert into public.inventories (household_id, name, category, unit, deduct_on_diaper_change)
            values (%L, 'Lingettes', 'wipes', 'lingettes', true)$q$, (select ha from ctx)), array['23514']);
delete from public.baby_events where id in ('e0000000-0000-4000-8000-0000000000d2', 'e0000000-0000-4000-8000-0000000000d3');
select tests.expect('changes supprimés : stock revenu à 10',
  (select remaining from public.inventory_levels where inventory_id = 'f0000000-0000-4000-8000-000000000001') = 10);

-- Lait maternel : impossible d'utiliser plus que le contenu
insert into public.breast_milk_stocks (id, household_id, volume_ml, pumped_at, storage)
select 'a1000000-0000-4000-8000-000000000001', ha, 100, now() - interval '1 day', 'fridge' from ctx;
insert into public.breast_milk_movements (household_id, stock_id, kind, delta_ml)
select ha, 'a1000000-0000-4000-8000-000000000001', 'use', -60 from ctx;
select tests.expect('lait restant : 40 ml',
  (select remaining_ml from public.breast_milk_stock_levels) = 40);
select tests.expect_error('utilisation supérieure au restant refusée',
  format($q$insert into public.breast_milk_movements (household_id, stock_id, kind, delta_ml)
            values (%L, 'a1000000-0000-4000-8000-000000000001', 'use', -50)$q$, (select ha from ctx)), array['23514']);

-- Tâche assignée à une personne d'un autre foyer refusée
select tests.expect_error('tâche assignée hors du foyer refusée',
  format($q$insert into public.family_tasks (household_id, title, assigned_to)
            values (%L, 'Test', 'cccccccc-0000-4000-8000-000000000003')$q$, (select ha from ctx)), array['23514']);

-- Document : chemin de stockage hors du dossier du foyer refusé
select tests.expect_error('document stocké hors du dossier du foyer refusé',
  format($q$insert into public.medical_documents (household_id, title, doc_type, storage_path, mime_type, size_bytes)
            values (%L, 'Doc', 'other', %L, 'application/pdf', 1000)$q$,
         (select ha from ctx), (select hc from ctx)::text || '/doc.pdf'), array['23514']);
select tests.expect_error('document de plus de 10 Mo refusé',
  format($q$insert into public.medical_documents (household_id, title, doc_type, storage_path, mime_type, size_bytes)
            values (%1$L, 'Doc', 'other', %1$L || '/doc.pdf', 'application/pdf', 20000000)$q$, (select ha from ctx)), array['23514']);
select tests.expect_error('format de document non autorisé refusé',
  format($q$insert into public.medical_documents (household_id, title, doc_type, storage_path, mime_type, size_bytes)
            values (%1$L, 'Doc', 'other', %1$L || '/doc.exe', 'application/x-msdownload', 1000)$q$, (select ha from ctx)), array['23514']);

-- -----------------------------------------------------------------------------
-- Catalogue : écriture réservée à l'administrateur, promotions expirées masquées
-- -----------------------------------------------------------------------------
select tests.expect_error('un parent ne peut pas modifier le catalogue',
  $q$insert into public.brands (name) values ('Marque pirate')$q$, array['42501']);

select tests.login('dddddddd-0000-4000-8000-000000000004');
insert into public.brands (id, name) values ('a2000000-0000-4000-8000-000000000001', 'Marque démo');
insert into public.retailers (id, name) values ('a3000000-0000-4000-8000-000000000001', 'Enseigne démo');
insert into public.product_categories (id, slug, name, kind) values ('a4000000-0000-4000-8000-000000000001', 'test-couches', 'Couches (test)', 'diapers');
insert into public.products (id, category_id, brand_id, name, size_label, units_per_pack)
values ('a5000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Couches démo', 'T3', 52);
insert into public.product_offers (product_id, retailer_id, price_eur, promo_price_eur, shipping_eur)
values ('a5000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 15.60, 13.00, 2.60);
select tests.expect_error('doublon de produit refusé',
  $q$insert into public.products (category_id, brand_id, name, size_label, units_per_pack)
     values ('a4000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'COUCHES DÉMO', 'T3', 52)$q$,
  array['23505']);
select tests.expect_error('couche sans taille ni conditionnement refusée',
  $q$insert into public.products (category_id, brand_id, name)
     values ('a4000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'Couches sans taille')$q$,
  array['23514']);
select tests.expect('catégories de référence présentes (7)',
  (select count(*) from public.product_categories where slug in ('couches', 'lingettes', 'poussettes', 'sieges-auto', 'lits-bebe', 'chaises-hautes', 'porte-bebes')) = 7);
insert into public.promotions (retailer_id, title, category, original_price_eur, promo_price_eur, starts_on, ends_on) values
  ('a3000000-0000-4000-8000-000000000001', 'Promo en cours', 'diapers', 20, 15, current_date - 2, current_date + 5),
  ('a3000000-0000-4000-8000-000000000001', 'Promo expirée',  'diapers', 20, 15, current_date - 20, current_date - 1);
select tests.expect('administrateur : voit toutes les promotions', (select count(*) from public.promotions) = 2);

select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect('parent : promotion expirée masquée automatiquement',
  (select count(*) from public.promotions) = 1 and (select title from public.promotions) = 'Promo en cours');
select tests.expect('prix par couche = 13,00 / 52 = 0,25 € ; livré = 15,60 / 52 = 0,30 €',
  (select unit_price_eur = 0.25 and delivered_unit_price_eur = 0.30 from public.offer_prices));
select tests.expect('réduction calculée : 25 %', (select discount_pct from public.promotions) = 25);
insert into public.favorites (product_id) values ('a5000000-0000-4000-8000-000000000001');
select tests.login('bbbbbbbb-0000-4000-8000-000000000002');
select tests.expect('favoris personnels : B ne voit pas ceux de A', (select count(*) from public.favorites) = 0);

-- -----------------------------------------------------------------------------
-- Retrait du second parent : il perd l'accès et peut recréer un foyer vide
-- -----------------------------------------------------------------------------
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select public.remove_household_member('bbbbbbbb-0000-4000-8000-000000000002');
select tests.login('bbbbbbbb-0000-4000-8000-000000000002');
select tests.expect('accès révoqué : B ne voit plus le foyer A',
  (select count(*) from public.babies) = 0 and (select count(*) from public.baby_events) = 0);
select public.ensure_household('Nouveau foyer');
select tests.expect('B dispose d''un nouveau foyer vide', (select count(*) from public.households) = 1);

-- -----------------------------------------------------------------------------
-- Limitation de débit et purge du journal
-- -----------------------------------------------------------------------------
select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect('limite de débit : 2 essais acceptés, le 3e refusé',
  public.consume_rate_limit('test', 2, 60) and public.consume_rate_limit('test', 2, 60) and not public.consume_rate_limit('test', 2, 60));
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect('limite de débit : comptée par utilisateur', public.consume_rate_limit('test', 2, 60));
select tests.expect_error('table des limites inaccessible directement', 'select * from public.rate_limit_hits', array['42501']);
select tests.expect_error('purge du journal réservée au serveur', 'select public.purge_audit_logs()', array['42501']);

-- -----------------------------------------------------------------------------
-- Effacement du compte (RGPD) : foyer partagé puis foyer seul
-- -----------------------------------------------------------------------------
reset role;
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('eeeeeeee-0000-4000-8000-000000000005', 'eve@exemple.test',  '{"display_name":"Eve"}',  'authenticated', 'authenticated'),
  ('ffffffff-0000-4000-8000-000000000006', 'fred@exemple.test', '{"display_name":"Fred"}', 'authenticated', 'authenticated');
create temp table ctx_del as
select (select household_id from public.household_members where user_id = 'eeeeeeee-0000-4000-8000-000000000005') as he;
grant select on ctx_del to authenticated;
delete from public.households where id = (select household_id from public.household_members where user_id = 'ffffffff-0000-4000-8000-000000000006');
insert into public.household_members (household_id, user_id, role) select he, 'ffffffff-0000-4000-8000-000000000006', 'parent' from ctx_del;
set role authenticated;
select tests.login('eeeeeeee-0000-4000-8000-000000000005');
insert into public.babies (household_id, first_name, birth_date) select he, 'Bébé partagé', current_date - 30 from ctx_del;
select tests.expect('effacement en foyer partagé : le compte part, le foyer reste', public.delete_my_account() = 'left_shared');
select tests.login('ffffffff-0000-4000-8000-000000000006');
select tests.expect('l''autre parent garde les données et devient propriétaire',
  (select count(*) from public.babies where first_name = 'Bébé partagé') = 1
  and (select role from public.household_members where user_id = 'ffffffff-0000-4000-8000-000000000006') = 'owner'
  and (select count(*) from public.household_members) = 1);
select tests.expect('effacement du dernier parent : foyer effacé', public.delete_my_account() = 'household_deleted');
reset role;
select tests.expect('comptes, profils, foyer, bébé et journal effacés',
  not exists (select 1 from auth.users where id in ('eeeeeeee-0000-4000-8000-000000000005', 'ffffffff-0000-4000-8000-000000000006'))
  and not exists (select 1 from public.profiles where id in ('eeeeeeee-0000-4000-8000-000000000005', 'ffffffff-0000-4000-8000-000000000006'))
  and not exists (select 1 from public.households where id = (select he from ctx_del))
  and not exists (select 1 from public.babies where first_name = 'Bébé partagé')
  and not exists (select 1 from public.audit_logs where household_id = (select he from ctx_del)));
select tests.expect('les autres comptes ne sont pas touchés', (select count(*) from auth.users) = 4);
set role authenticated;

-- -----------------------------------------------------------------------------
-- Console d'administration : comptes et données
-- -----------------------------------------------------------------------------
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
reset role;
insert into public.budgets (household_id, month, amount_eur) select ha, date '2026-01-01', 150 from ctx;
set role authenticated;
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect_error('admin : liste des comptes refusée à un parent', 'select public.admin_users()', array['42501']);
select tests.expect_error('admin : tables refusées à un parent', 'select public.admin_tables()', array['42501']);
select tests.expect_error('admin : modification de données refusée à un parent',
  $q$select public.admin_update_row('babies', '{"id":"b0000000-0000-4000-8000-0000000000b1"}', '{"first_name":"X"}')$q$, array['42501']);
select tests.expect_error('admin : mot de passe d''un autre refusé à un parent',
  $q$select public.admin_set_password('cccccccc-0000-4000-8000-000000000003', 'Nouveau-2026')$q$, array['42501']);
select tests.expect_error('admin : fonctions internes inaccessibles',
  $q$select public.delete_account_internal('cccccccc-0000-4000-8000-000000000003')$q$, array['42501']);

select tests.login('dddddddd-0000-4000-8000-000000000004');
select tests.expect('admin : liste et recherche des comptes',
  (public.admin_users() ->> 'total')::int = 4
  and (public.admin_users('camille') -> 'rows' -> 0 ->> 'email') = 'camille@exemple.test'
  and (public.admin_users('camille') -> 'rows' -> 0 ->> 'household_name') is not null);
select tests.expect('admin : tables listées, table sans clé exclue',
  exists (select 1 from jsonb_array_elements(public.admin_tables()) t where t ->> 'table' = 'babies' and (t ->> 'rows')::int >= 1)
  and not exists (select 1 from jsonb_array_elements(public.admin_tables()) t where t ->> 'table' = 'rate_limit_hits'));
select tests.expect('admin : lignes de toutes les familles, recherche',
  (public.admin_table_rows('babies', 'LOU') ->> 'total')::int >= 1
  and (public.admin_table_rows('babies', 'aucun-bebe-de-ce-nom') ->> 'total')::int = 0);
select tests.expect('admin : colonne secrète masquée et non modifiable',
  exists (select 1 from jsonb_array_elements(public.admin_table_rows('household_invitations') -> 'columns') c
           where c ->> 'name' = 'token_hash' and (c ->> 'masked')::boolean and not (c ->> 'editable')::boolean)
  and not exists (select 1 from jsonb_array_elements(public.admin_table_rows('household_invitations') -> 'rows') r where r ? 'token_hash'));
select public.admin_update_row('babies', '{"id":"b0000000-0000-4000-8000-0000000000b1"}', '{"first_name":"Lou-Anne","birth_weight_kg":"3.5"}');
select tests.expect('admin : ligne modifiée (valeurs converties au bon type)',
  (public.admin_table_rows('babies', 'lou-anne') -> 'rows' -> 0 ->> 'birth_weight_kg')::numeric = 3.5);
select tests.expect('admin : modification journalisée sans les valeurs',
  exists (select 1 from public.audit_logs where action = 'admin_update' and entity = 'babies' and actor_id = 'dddddddd-0000-4000-8000-000000000004'
           and details = '{"columns":["first_name","birth_weight_kg"]}'::jsonb));
select tests.expect_error('admin : clé primaire non modifiable',
  $q$select public.admin_update_row('babies', '{"id":"b0000000-0000-4000-8000-0000000000b1"}', '{"id":"b0000000-0000-4000-8000-0000000000b9"}')$q$, array['22023']);
select tests.expect_error('admin : rôle administrateur non modifiable par l''éditeur',
  format($q$select public.admin_update_row('profiles', '{"id":"%s"}', '{"is_admin":true}')$q$, 'aaaaaaaa-0000-4000-8000-000000000001'), array['22023']);
select tests.expect_error('admin : contraintes de la table toujours appliquées',
  $q$select public.admin_update_row('babies', '{"id":"b0000000-0000-4000-8000-0000000000b1"}', format('{"birth_date":"%s"}', current_date + 10)::jsonb)$q$, array['23514']);
select tests.expect_error('admin : table inconnue refusée (pas d''injection)',
  $q$select public.admin_table_rows('babies; drop table public.babies')$q$, array['22023']);
select tests.expect_error('admin : table système refusée', $q$select public.admin_table_rows('pg_authid')$q$, array['22023']);
select tests.expect_error('admin : journal non modifiable',
  $q$select public.admin_delete_row('audit_logs', '{"id":1}')$q$, array['22023']);
select tests.expect_error('admin : ligne introuvable signalée',
  $q$select public.admin_delete_row('babies', '{"id":"b0000000-0000-4000-8000-0000000000ff"}')$q$, array['P0002']);
select public.admin_delete_row('budgets', format('{"household_id":"%s","month":"2026-01-01"}', (select ha from ctx))::jsonb);
select tests.expect('admin : suppression par clé composée',
  (public.admin_table_rows('budgets', '2026-01-01') ->> 'total')::int = 0);

select tests.expect_error('admin : mot de passe faible refusé',
  $q$select public.admin_set_password('cccccccc-0000-4000-8000-000000000003', 'court')$q$, array['22023']);
select tests.expect_error('admin : compte introuvable signalé',
  $q$select public.admin_set_password('99999999-0000-4000-8000-000000000099', 'Nouveau-mdp-2026')$q$, array['P0002']);
select public.admin_set_password('cccccccc-0000-4000-8000-000000000003', 'Nouveau-mdp-2026');
select tests.expect_error('admin : pas de blocage de son propre compte',
  $q$select public.admin_set_blocked('dddddddd-0000-4000-8000-000000000004', true)$q$, array['22023']);
select tests.expect_error('admin : pas de retrait de son propre rôle',
  $q$select public.admin_set_admin('dddddddd-0000-4000-8000-000000000004', false)$q$, array['22023']);
select tests.expect_error('admin : pas de suppression de son propre compte ici',
  $q$select public.admin_delete_user('dddddddd-0000-4000-8000-000000000004')$q$, array['22023']);
select public.admin_set_blocked('cccccccc-0000-4000-8000-000000000003', true);
reset role;
select tests.expect('blocage : date finie (lisible par Supabase Auth), sessions fermées',
  (select isfinite(banned_until) and banned_until > now() + interval '50 years' from auth.users where id = 'cccccccc-0000-4000-8000-000000000003'));
set role authenticated;
select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect('compte bloqué : plus aucune donnée visible', public.my_account_blocked() and (select count(*) from public.households) = 0);
select tests.login('dddddddd-0000-4000-8000-000000000004');
select public.admin_set_blocked('cccccccc-0000-4000-8000-000000000003', false);
select public.admin_set_admin('cccccccc-0000-4000-8000-000000000003', true);
select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect('compte débloqué et promu administrateur', not public.my_account_blocked() and (select count(*) from public.households) = 1 and public.is_admin());
select tests.login('dddddddd-0000-4000-8000-000000000004');
select public.admin_set_admin('cccccccc-0000-4000-8000-000000000003', false);
reset role;
select tests.expect('nouveau mot de passe enregistré (bcrypt), jamais en clair',
  (select encrypted_password = extensions.crypt('Nouveau-mdp-2026', encrypted_password) from auth.users where id = 'cccccccc-0000-4000-8000-000000000003')
  and not exists (select 1 from public.audit_logs where details::text like '%Nouveau-mdp%'));
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('99999999-0000-4000-8000-000000000007', 'gil@exemple.test', '{}', 'authenticated', 'authenticated');
set role authenticated;
select tests.login('dddddddd-0000-4000-8000-000000000004');
select tests.expect('admin : suppression d''un compte et de son foyer',
  public.admin_delete_user('99999999-0000-4000-8000-000000000007') = 'household_deleted');
select tests.expect('admin : compte supprimé absent de la liste, rôle retiré à C',
  (public.admin_users('gil@') ->> 'total')::int = 0
  and (public.admin_users('autre@') -> 'rows' -> 0 ->> 'is_admin')::boolean = false);

-- -----------------------------------------------------------------------------
-- Annuaire de soins : lecture pour les comptes connectés, écriture réservée à l'import
-- -----------------------------------------------------------------------------
reset role;
insert into public.communes (code, name, search_name, postal_codes, department, lat, lon, population) values
  ('99001', 'Testville', 'testville', '{99100}', '99', 45.0, 5.0, 1000),
  ('99002', 'Testville Nord', 'testville nord', '{99110,99120}', '99', 45.1, 5.0, 500);
insert into public.care_places (id, kind, name, lat, lon, geo_precision, source, source_id) values
  ('t:ped', 'pediatrician', 'Dr Test', 45.02, 5.0, 'address', 'RPPS', '1'),
  ('t:pmi', 'pmi', 'PMI Test', 45.0, 5.1, 'address', 'FINESS', '2'),
  ('t:sup', 'pediatric_emergency', 'Urgences Test', 45.2, 5.0, 'address', 'FINESS', '3');
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
set role authenticated;
select tests.expect('soins : un parent lit l''annuaire', (select count(*) from public.care_places where id like 't:%') = 3);
select tests.expect('soins : code postal → commune', (select name from public.search_communes('99100') limit 1) = 'Testville');
select tests.expect('soins : nom → commune la plus peuplée d''abord', (select name from public.search_communes('testville') limit 1) = 'Testville');
select tests.expect('soins : 5 km → pédiatre à 2,2 km seulement',
  (select array_agg(id order by distance_km) from public.search_care_places(45.0, 5.0, 5, null)) = array['t:ped']);
select tests.expect('soins : 10 km → pédiatre et PMI (7,9 km), triés par distance',
  (select array_agg(id order by distance_km) from public.search_care_places(45.0, 5.0, 10, null)) = array['t:ped', 't:pmi']);
select tests.expect('soins : 30 km + filtre urgences pédiatriques',
  (select array_agg(id) from public.search_care_places(45.0, 5.0, 30, array['pediatric_emergency'])) = array['t:sup']);
select tests.expect_error('soins : rayon hors liste refusé', 'select * from public.search_care_places(45, 5, 7, null)', array['22023']);
select tests.expect_error('soins : position invalide refusée', 'select * from public.search_care_places(95, 5, 5, null)', array['22023']);
select tests.expect_error('soins : un parent ne peut pas ajouter un lieu',
  $q$insert into public.care_places (id, kind, name, lat, lon, geo_precision, source, source_id) values ('x', 'pmi', 'x', 1, 1, 'address', 'FINESS', 'x')$q$, array['42501']);
select tests.expect_error('soins : un parent ne peut pas modifier une commune', $q$update public.communes set name = 'x' where code = '99001'$q$, array['42501']);
-- Favoris de soins : partagés par le foyer. B revient dans le foyer de A ; C a son propre foyer.
reset role;
delete from public.households where id = (select household_id from public.household_members where user_id = 'bbbbbbbb-0000-4000-8000-000000000002');
insert into public.household_members (household_id, user_id, role) select ha, 'bbbbbbbb-0000-4000-8000-000000000002', 'parent' from ctx;
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
set role authenticated;
insert into public.household_care_favorites (household_id, care_place_id, care_place_label, created_by)
  select ha, 't:ped', 'Dr Test', 'cccccccc-0000-4000-8000-000000000003' from ctx;
select tests.expect('soins : favori ajouté au foyer, auteur imposé par la base',
  (select created_by from public.household_care_favorites where care_place_id = 't:ped') = 'aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect_error('soins : favori en double refusé',
  $q$insert into public.household_care_favorites (household_id, care_place_id, care_place_label) select ha, 't:ped', 'Dr Test' from ctx$q$, array['23505']);
select tests.expect_error('soins : favori sans nom refusé',
  $q$insert into public.household_care_favorites (household_id, care_place_id) select ha, 't:pmi' from ctx$q$, array['23502']);
select tests.expect_error('soins : favori dans un autre foyer refusé',
  $q$insert into public.household_care_favorites (household_id, care_place_id, care_place_label) select hc, 't:pmi', 'PMI Test' from ctx$q$, array['42501']);
select tests.expect_error('soins : un favori ne se modifie pas',
  $q$update public.household_care_favorites set care_place_label = 'Autre'$q$, array['42501']);
select tests.login('bbbbbbbb-0000-4000-8000-000000000002');
select tests.expect('soins : l''autre parent voit le favori du foyer',
  (select array_agg(care_place_id) from public.household_care_favorites) = array['t:ped']);
delete from public.household_care_favorites where care_place_id = 't:ped';
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect('soins : l''autre parent peut le retirer', (select count(*) from public.household_care_favorites) = 0);
insert into public.household_care_favorites (household_id, care_place_id, care_place_label) select ha, 't:pmi', 'PMI Test' from ctx;
select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect('soins : un autre foyer ne voit pas ces favoris', (select count(*) from public.household_care_favorites) = 0);
delete from public.household_care_favorites;
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect('soins : un autre foyer ne peut pas les retirer', (select count(*) from public.household_care_favorites) = 1);

-- -----------------------------------------------------------------------------
-- Contexte de l'application en un appel (0029) : mêmes droits que les lectures séparées
-- -----------------------------------------------------------------------------
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
set role authenticated;
select tests.expect('contexte : foyer, profil et bébés du foyer',
  (select (c->>'household_id')::uuid = ctx.ha and c->'profile'->>'id' = 'aaaaaaaa-0000-4000-8000-000000000001'
          and jsonb_array_length(c->'babies') = (select count(*) from public.babies where household_id = ctx.ha)
          and jsonb_array_length(c->'members') >= 1
   from (select public.app_context() as c) x, ctx));
select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect('contexte : un autre foyer ne voit ni le foyer ni les bébés de A',
  (select (c->>'household_id')::uuid = ctx.hc
          and not exists (select 1 from jsonb_array_elements(c->'babies') b where (b->>'household_id')::uuid = ctx.ha)
   from (select public.app_context() as c) x, ctx));
reset role;
set role anon;
select tests.expect_error('contexte : refusé sans compte', 'select public.app_context()', array['42501']);
reset role;
set role authenticated;

-- -----------------------------------------------------------------------------
-- Mes soignants : partagés par le foyer (domaine santé), adresse e-mail vérifiée
-- -----------------------------------------------------------------------------
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
set role authenticated;
insert into public.care_contacts (household_id, kind, name, phone, email, created_by)
  select ha, 'pediatrician', 'Dr Test', '01 02 03 04 05', 'dr.test@exemple.test', 'cccccccc-0000-4000-8000-000000000003' from ctx;
select tests.expect('soignants : ajouté au foyer, auteur imposé par la base',
  (select created_by from public.care_contacts where name = 'Dr Test') = 'aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect_error('soignants : e-mail invalide refusé',
  $q$insert into public.care_contacts (household_id, kind, name, email) select ha, 'pharmacy', 'Pharmacie', 'pas-un-email' from ctx$q$, array['23514']);
select tests.expect_error('soignants : type inconnu refusé',
  $q$insert into public.care_contacts (household_id, kind, name) select ha, 'garage', 'X' from ctx$q$, array['23514']);
select tests.expect_error('soignants : dans un autre foyer refusé',
  $q$insert into public.care_contacts (household_id, kind, name) select hc, 'pharmacy', 'X' from ctx$q$, array['42501']);
select tests.login('bbbbbbbb-0000-4000-8000-000000000002');
update public.care_contacts set notes = 'Le mardi';
select tests.expect('soignants : l''autre parent le voit et le modifie',
  (select count(*) from public.care_contacts where notes = 'Le mardi') = 1);
select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect('soignants : invisible pour un autre foyer', (select count(*) from public.care_contacts) = 0);
delete from public.care_contacts;
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect('soignants : un autre foyer ne peut pas le supprimer', (select count(*) from public.care_contacts) = 1);
delete from public.care_contacts;

-- -----------------------------------------------------------------------------
-- Marques préférées du comparateur : 1 à 3 par produit, partagées par le foyer
-- -----------------------------------------------------------------------------
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
set role authenticated;
insert into public.brand_preferences (household_id, item, brands, updated_by)
  select ha, 'couches', array['Pampers', 'Huggies'], 'cccccccc-0000-4000-8000-000000000003' from ctx;
select tests.expect('marques : enregistrées pour le foyer, auteur imposé par la base',
  (select updated_by from public.brand_preferences where item = 'couches') = 'aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect_error('marques : produit inconnu refusé',
  $q$insert into public.brand_preferences (household_id, item, brands) select ha, 'poussette', array['X'] from ctx$q$, array['23514']);
select tests.expect_error('marques : plus de 3 refusées',
  $q$insert into public.brand_preferences (household_id, item, brands) select ha, 'lait', array['A', 'B', 'C', 'D'] from ctx$q$, array['23514']);
select tests.expect_error('marques : liste vide refusée',
  $q$insert into public.brand_preferences (household_id, item, brands) select ha, 'lait', array[]::text[] from ctx$q$, array['23514']);
select tests.expect_error('marques : doublon refusé',
  $q$insert into public.brand_preferences (household_id, item, brands) select ha, 'lait', array['Guigoz', 'Guigoz'] from ctx$q$, array['23514']);
select tests.expect_error('marques : marque vide refusée',
  $q$insert into public.brand_preferences (household_id, item, brands) select ha, 'lait', array['  '] from ctx$q$, array['23514']);
select tests.expect_error('marques : une seule ligne par produit',
  $q$insert into public.brand_preferences (household_id, item, brands) select ha, 'couches', array['Joone'] from ctx$q$, array['23505']);
select tests.expect_error('marques : dans un autre foyer refusé',
  $q$insert into public.brand_preferences (household_id, item, brands) select hc, 'lait', array['Guigoz'] from ctx$q$, array['42501']);
select tests.login('bbbbbbbb-0000-4000-8000-000000000002');
update public.brand_preferences set brands = array['Lotus Baby', 'Pampers', 'Joone'] where item = 'couches';
select tests.expect('marques : l''autre parent les voit et les change',
  (select brands from public.brand_preferences where item = 'couches') = array['Lotus Baby', 'Pampers', 'Joone']);
select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect('marques : invisibles pour un autre foyer', (select count(*) from public.brand_preferences) = 0);
delete from public.brand_preferences;
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect('marques : un autre foyer ne peut pas les supprimer', (select count(*) from public.brand_preferences) = 1);
delete from public.brand_preferences;
reset role;
set role anon;
select tests.expect_error('marques : refusées sans compte', 'select * from public.brand_preferences', array['42501']);
reset role;

-- -----------------------------------------------------------------------------
-- Stocks (0032) : lingettes déduites à chaque change, seuil, codes-barres du foyer
-- -----------------------------------------------------------------------------
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
set role authenticated;
insert into public.inventories (id, household_id, name, category, unit, per_diaper_change)
  select 'f0000000-0000-4000-8000-0000000000a2', ha, 'Lingettes test', 'wipes', 'lingettes', 2 from ctx;
insert into public.inventory_movements (household_id, inventory_id, kind, quantity)
  select ha, 'f0000000-0000-4000-8000-0000000000a2', 'initial', 64 from ctx;
select tests.expect('stock : niveau après le dernier achat (base du seuil de 10 %)',
  (select restock_level from public.inventory_levels where inventory_id = 'f0000000-0000-4000-8000-0000000000a2') = 64);
insert into public.baby_events (id, household_id, baby_id, type, started_at, data)
  select 'e0000000-0000-4000-8000-0000000000d9', ha, 'b0000000-0000-4000-8000-0000000000b1', 'diaper', now() - interval '1 minute', '{"kind":"wet"}' from ctx;
select tests.expect('change : une couche et 2 lingettes déduites',
  (select remaining from public.inventory_levels where inventory_id = 'f0000000-0000-4000-8000-0000000000a2') = 62
  and (select count(*) from public.inventory_movements where baby_event_id = 'e0000000-0000-4000-8000-0000000000d9') = 2);
delete from public.baby_events where id = 'e0000000-0000-4000-8000-0000000000d9';
select tests.expect('change supprimé : lingettes rendues',
  (select remaining from public.inventory_levels where inventory_id = 'f0000000-0000-4000-8000-0000000000a2') = 64);
select tests.expect_error('lingettes par change : réservé aux lingettes',
  format($q$update public.inventories set per_diaper_change = 1 where id = 'f0000000-0000-4000-8000-000000000001'$q$), array['23514']);
select tests.expect_error('un seul stock de lingettes déduit par foyer',
  $q$insert into public.inventories (household_id, name, category, unit, per_diaper_change) select ha, 'Autres lingettes', 'wipes', 'lingettes', 3 from ctx$q$, array['23505']);
select tests.expect_error('seuil négatif refusé',
  $q$update public.inventories set alert_threshold = -1 where id = 'f0000000-0000-4000-8000-0000000000a2'$q$, array['23514']);
insert into public.inventory_barcodes (household_id, barcode, inventory_id, pack_quantity, product_name)
  select ha, '3700000000001', 'f0000000-0000-4000-8000-0000000000a2', 64, 'Lingettes x64' from ctx;
select tests.expect('code-barres : associé au stock, auteur noté',
  (select created_by from public.inventory_barcodes where barcode = '3700000000001') = 'aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect_error('code-barres : chiffres seulement',
  $q$insert into public.inventory_barcodes (household_id, barcode, inventory_id) select ha, '37000abc', 'f0000000-0000-4000-8000-0000000000a2' from ctx$q$, array['23514']);
select tests.expect_error('code-barres : déjà associé dans le foyer',
  $q$insert into public.inventory_barcodes (household_id, barcode, inventory_id) select ha, '3700000000001', 'f0000000-0000-4000-8000-000000000001' from ctx$q$, array['23505']);
select tests.expect_error('code-barres : dans un autre foyer refusé',
  $q$insert into public.inventory_barcodes (household_id, barcode, inventory_id) select hc, '3700000000002', 'f0000000-0000-4000-8000-0000000000a2' from ctx$q$, array['42501', '23503']);
select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect('code-barres : invisible pour un autre foyer', (select count(*) from public.inventory_barcodes) = 0);
reset role;
set role anon;
select tests.expect_error('code-barres : refusé sans compte', 'select * from public.inventory_barcodes', array['42501']);
select tests.expect_error('alertes de stock : secret requis', $q$select public.push_stock_alerts('x')$q$, array['42501']);
reset role;
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
set role authenticated;

-- Lait infantile déduit à chaque biberon (fraction de boîte, corrigée si le biberon change)
insert into public.inventories (household_id, name, category, unit, deduct_on_bottle, ml_per_unit)
  select ha, 'Lait test', 'formula', 'boîtes', true, 5600 from ctx;
insert into public.inventory_movements (household_id, inventory_id, kind, quantity)
  select ha, (select id from public.inventories where name = 'Lait test'), 'initial', 2 from ctx;
insert into public.baby_events (id, household_id, baby_id, type, started_at, data)
  select 'b0000000-0000-4000-8000-00000000f001', ha, 'b0000000-0000-4000-8000-0000000000b1', 'bottle', now() - interval '1 hour', '{"volume_ml": 140, "milk_type": "formula"}' from ctx;
select tests.expect('lait : 140 ml retirent 0,025 boîte',
  (select remaining from public.inventory_levels where name = 'Lait test') = 1.975);
update public.baby_events set data = '{"volume_ml": 140, "milk_type": "breast_milk"}' where id = 'b0000000-0000-4000-8000-00000000f001';
select tests.expect('lait : un biberon de lait maternel ne compte pas',
  (select remaining from public.inventory_levels where name = 'Lait test') = 2);
select tests.expect_error('lait : déduction sans ml par boîte refusée',
  $q$insert into public.inventories (household_id, name, category, unit, deduct_on_bottle) select ha, 'Lait sans ml', 'formula', 'boîtes', true from ctx$q$, array['23514']);
select tests.expect_error('lait : déduction réservée au lait infantile',
  $q$insert into public.inventories (household_id, name, category, unit, deduct_on_bottle, ml_per_unit) select ha, 'Lingettes x', 'wipes', 'lingettes', true, 500 from ctx$q$, array['23514']);
delete from public.baby_events where id = 'b0000000-0000-4000-8000-00000000f001';
reset role;
delete from public.inventories where name = 'Lait test';
set role authenticated;

-- -----------------------------------------------------------------------------
-- Notifications : abonnements personnels, journal et données de la tâche fermés
-- -----------------------------------------------------------------------------
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect('notifications : abonnement de l''appareil',
  public.save_push_subscription('https://fcm.googleapis.com/fcm/send/test-a', repeat('A', 87), repeat('B', 22), true, true, true) is not null);
select tests.expect('notifications : visible par son titulaire', (select count(*) from public.push_subscriptions) = 1);
select tests.expect_error('notifications : pas d''insertion directe (adresse choisie par le site seulement)',
  $q$insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://fcm.googleapis.com/x', repeat('A', 87), repeat('B', 22))$q$, array['42501']);
select tests.expect_error('notifications : journal des envois inaccessible', 'select * from public.push_sent', array['42501']);
select tests.expect_error('notifications : données de la tâche refusées sans secret', $q$select public.push_tick_data(repeat('y', 40))$q$, array['42501']);
select tests.expect_error('notifications : réservation refusée sans secret', $q$select public.push_claim(repeat('y', 40), '[]')$q$, array['42501']);
select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect('notifications : un autre compte ne voit pas l''abonnement', (select count(*) from public.push_subscriptions) = 0);
select tests.expect('notifications : le même appareil passe au compte qui s''y abonne',
  public.save_push_subscription('https://fcm.googleapis.com/fcm/send/test-a', repeat('C', 87), repeat('D', 22), false, false, true) is not null);
select tests.expect('notifications : abonnement repris par ce compte', (select count(*) from public.push_subscriptions) = 1);
select tests.login('aaaaaaaa-0000-4000-8000-000000000001');
select tests.expect('notifications : l''ancien compte ne l''a plus', (select count(*) from public.push_subscriptions) = 0);
reset role;
insert into private.push_cron (id, secret_hash) values (1, extensions.digest('secret-de-test-secret-de-test-0123456789', 'sha256'))
  on conflict (id) do update set secret_hash = excluded.secret_hash;
set role anon;
select set_config('request.jwt.claim.sub', '', true);
select tests.expect('notifications : la tâche lit ses données avec le secret',
  jsonb_array_length(public.push_tick_data('secret-de-test-secret-de-test-0123456789') -> 'subscriptions') = 1);
select tests.expect_error('notifications : mauvais secret refusé', $q$select public.push_tick_data('mauvais-secret-mauvais-secret-0123456789')$q$, array['42501']);
select tests.expect_error('notifications : abonnements illisibles sans compte', 'select * from public.push_subscriptions', array['42501']);
select tests.expect_error('notifications : schéma privé fermé', 'select * from private.push_cron', array['42501']);

-- -----------------------------------------------------------------------------
-- Visiteur non connecté : aucun accès
-- -----------------------------------------------------------------------------
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', true);
select tests.expect_error('anonyme : lecture des bébés refusée', 'select * from public.babies', array['42501']);
select tests.expect_error('anonyme : lecture du catalogue refusée', 'select * from public.products', array['42501']);
select tests.expect_error('anonyme : appel RPC refusé', $q$select public.ensure_household('x')$q$, array['42501']);
select tests.expect_error('anonyme : effacement de compte refusé', 'select public.delete_my_account()', array['42501']);
select tests.expect_error('anonyme : console d''administration refusée', 'select public.admin_users()', array['42501']);
select tests.expect_error('anonyme : annuaire de soins refusé', 'select * from public.care_places', array['42501']);
select tests.expect_error('anonyme : recherche de soins refusée', 'select * from public.search_care_places(45, 5, 5, null)', array['42501']);
select tests.expect_error('anonyme : favoris de soins refusés', 'select * from public.household_care_favorites', array['42501']);

-- -----------------------------------------------------------------------------
-- Essai sans compte (connexion anonyme Supabase) : foyer propre, ni invitation
-- ni fichier, purge des essais inactifs réservée à service_role.
-- -----------------------------------------------------------------------------
reset role;
insert into auth.users (id, email, raw_user_meta_data, aud, role, is_anonymous, created_at, last_sign_in_at) values
  ('eeeeeeee-0000-4000-8000-000000000005', null, '{"display_name":"Invité"}', 'authenticated', 'authenticated', true, now(), now()),
  ('eeeeeeee-0000-4000-8000-000000000006', null, '{}', 'authenticated', 'authenticated', true, now() - interval '40 days', now() - interval '40 days');
select tests.expect('essai sans compte : profil « Invité », foyer et rôle propriétaire créés',
  (select display_name = 'Invité' from public.profiles where id = 'eeeeeeee-0000-4000-8000-000000000005')
  and exists (select 1 from public.household_members where user_id = 'eeeeeeee-0000-4000-8000-000000000005' and role = 'owner'));

set role authenticated;
select set_config('request.jwt.claim.sub', 'eeeeeeee-0000-4000-8000-000000000005', true),
       set_config('request.jwt.claims', json_build_object('sub', 'eeeeeeee-0000-4000-8000-000000000005', 'role', 'authenticated', 'is_anonymous', true)::text, true);
select tests.expect('essai sans compte : reconnu par la base', public.is_anonymous_user());
select tests.expect('essai sans compte : ne voit que son foyer',
  (select count(*) from public.households) = 1 and (select count(*) from public.babies) = 0);
select tests.expect_error('essai sans compte : invitation refusée',
  $q$select public.create_household_invitation('proche@exemple.test', 'grand_mere', null, null, 'Mamie')$q$, array['42501']);
-- (envoi de fichier : vérifié par le parcours e2e, la base de test n'a pas de schéma storage)
select tests.expect_error('purge des essais : refusée à un utilisateur', 'select public.purge_anonymous_users(30)', array['42501']);
select tests.login('cccccccc-0000-4000-8000-000000000003');
select tests.expect('compte normal : pas considéré comme un essai', not public.is_anonymous_user());

reset role;
create temp table purge_check as
  select (select count(*) from auth.users where not is_anonymous) as regular_before, public.purge_anonymous_users(30) as purged;
select tests.expect('purge des essais : seul l''essai inactif depuis 40 jours est effacé',
  (select purged from purge_check) = 1
  and not exists (select 1 from auth.users where id = 'eeeeeeee-0000-4000-8000-000000000006')
  and not exists (select 1 from public.household_members where user_id = 'eeeeeeee-0000-4000-8000-000000000006')
  and exists (select 1 from auth.users where id = 'eeeeeeee-0000-4000-8000-000000000005')
  and (select count(*) from auth.users where not is_anonymous) = (select regular_before from purge_check));

reset role;
\echo 'TOUS LES TESTS DE SÉCURITÉ SONT PASSÉS'
rollback;
