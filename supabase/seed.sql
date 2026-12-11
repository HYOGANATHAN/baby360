-- =============================================================================
-- Baby 360 — jeu de démonstration (DÉVELOPPEMENT LOCAL UNIQUEMENT)
--
-- Compte fictif : demo@exemple.test / mot de passe : Demo-bebe-2026
-- (identifiants de test pour la pile locale ; à ne jamais créer en production)
--
-- Contenu : un foyer « Famille démo », un bébé fictif « Lou » né il y a 75 jours,
-- 14 jours d'activités générées (biberons, sommeil, couches, bains…) et des
-- mesures de croissance. Aucune donnée réelle, aucune donnée médicale réelle.
--
-- Garde-fou : ne fait rien si la base contient un compte hors du domaine
-- de test exemple.test, ou si le compte de démonstration existe déjà.
-- =============================================================================
do $seed$
declare
  v_user   uuid := 'de300000-0000-4000-8000-000000000001';
  v_baby   uuid := 'de300000-0000-4000-8000-0000000000b1';
  v_house  uuid;
  v_today  date := (now() at time zone 'Europe/Paris')::date;
  v_day    date;
  v_i      int;
  v_at     timestamptz;
  v_kinds  text[] := array['wet', 'wet', 'mixed', 'wet', 'dirty', 'wet'];
  paris    constant text := 'Europe/Paris';
begin
  if exists (select 1 from auth.users where email not like '%@exemple.test') then
    raise notice 'Seed ignoré : la base contient des comptes réels.';
    return;
  end if;
  if exists (select 1 from auth.users where id = v_user) then
    raise notice 'Seed déjà appliqué.';
    return;
  end if;

  -- Compte (le trigger handle_new_user crée le profil et le foyer)
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values (
    '00000000-0000-0000-0000-000000000000', v_user, 'authenticated', 'authenticated', 'demo@exemple.test',
    extensions.crypt('Demo-bebe-2026', extensions.gen_salt('bf')), now(),
    '{"provider": "email", "providers": ["email"]}', '{"display_name": "Camille (démo)"}', now(), now(),
    '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (v_user::text, v_user,
          jsonb_build_object('sub', v_user::text, 'email', 'demo@exemple.test', 'email_verified', true),
          'email', now(), now(), now());

  select household_id into v_house from public.household_members where user_id = v_user;
  update public.households set name = 'Famille démo' where id = v_house;

  insert into public.babies (id, household_id, first_name, birth_date, sex, birth_weight_kg, birth_length_cm, created_by)
  values (v_baby, v_house, 'Lou', v_today - 75, 'female', 3.42, 50, v_user);

  for v_day in select generate_series(v_today - 13, v_today, interval '1 day')::date loop
    -- Biberons toutes les 3 h environ, de 6 h à 0 h
    for v_i in 0..6 loop
      v_at := ((v_day + time '06:15' + make_interval(mins => v_i * 185 + (extract(doy from v_day)::int * 7 + v_i * 13) % 25))
               at time zone paris);
      if v_at < now() then
        insert into public.baby_events (household_id, baby_id, type, started_at, data, created_by)
        values (v_house, v_baby, 'bottle', v_at,
                jsonb_build_object('volume_ml', 120 + ((v_i * 30 + extract(doy from v_day)::int * 10) % 70) / 10 * 10,
                                   'milk_type', case when v_i % 3 = 0 then 'breast_milk' else 'formula' end),
                v_user);
      end if;
    end loop;

    -- Couches
    for v_i in 1..6 loop
      v_at := ((v_day + time '06:40' + make_interval(mins => v_i * 170)) at time zone paris);
      if v_at < now() then
        insert into public.baby_events (household_id, baby_id, type, started_at, data, created_by)
        values (v_house, v_baby, 'diaper', v_at,
                jsonb_build_object('kind', v_kinds[1 + (v_i + extract(doy from v_day)::int) % 6]), v_user);
      end if;
    end loop;

    -- Deux siestes
    for v_i in 0..1 loop
      v_at := ((v_day + time '10:00' + make_interval(mins => v_i * 300)) at time zone paris);
      if v_at + interval '90 minutes' < now() then
        insert into public.baby_events (household_id, baby_id, type, started_at, ended_at, data, created_by)
        values (v_house, v_baby, 'sleep', v_at, v_at + make_interval(mins => 55 + (extract(doy from v_day)::int * 11 + v_i * 17) % 40),
                '{"kind": "nap"}', v_user);
      end if;
    end loop;

    -- Nuit (21 h → 6 h 15 le lendemain), seulement si elle est terminée
    v_at := ((v_day + time '21:00') at time zone paris);
    if ((v_day + 1 + time '06:15') at time zone paris) < now() then
      insert into public.baby_events (household_id, baby_id, type, started_at, ended_at, data, created_by)
      values (v_house, v_baby, 'sleep', v_at, (v_day + 1 + time '06:15') at time zone paris, '{"kind": "night"}', v_user);
    end if;

    -- Bain un jour sur deux
    v_at := ((v_day + time '19:00') at time zone paris);
    if extract(doy from v_day)::int % 2 = 0 and v_at < now() then
      insert into public.baby_events (household_id, baby_id, type, started_at, data, created_by)
      values (v_house, v_baby, 'bath', v_at, '{}', v_user);
    end if;
  end loop;

  insert into public.baby_events (household_id, baby_id, type, started_at, data, created_by)
  values (v_house, v_baby, 'temperature', ((v_today - 3 + time '18:30') at time zone paris), '{"celsius": 37.4}', v_user),
         (v_house, v_baby, 'note', ((v_today - 1 + time '15:00') at time zone paris),
          '{"text": "Premiers vrais sourires aujourd''hui (exemple de note)."}', v_user);

  -- Croissance : une mesure par quinzaine environ
  insert into public.growth_records (household_id, baby_id, measured_at, weight_kg, length_cm, head_cm, created_by)
  select v_house, v_baby, ((v_today - 75 + d + time '12:00') at time zone paris),
         round((3.42 + d * 0.029)::numeric, 2), round((50 + d * 0.11)::numeric, 1), round((34.5 + d * 0.06)::numeric, 1), v_user
  from unnest(array[7, 21, 35, 49, 63, 74]) as d;

  raise notice 'Jeu de démonstration créé : demo@exemple.test';
end
$seed$;
