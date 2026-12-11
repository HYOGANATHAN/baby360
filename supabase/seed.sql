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

-- =============================================================================
-- Catalogue fictif (phase 3) et compte administrateur de test.
-- Marques, enseignes et prix INVENTÉS (is_demo = true) : aucune enseigne réelle.
-- Compte : admin@exemple.test / mot de passe : Admin-demo-2026 (pile locale)
-- Mêmes garde-fous que ci-dessus ; ne fait rien si le catalogue démo existe.
-- =============================================================================
do $catalog$
declare
  v_admin  uuid := 'de300000-0000-4000-8000-0000000000ad';
  v_today  date := (now() at time zone 'Europe/Paris')::date;
  v_cat    uuid;
  v_prod   uuid;
  v_brand  record;
  v_size   record;
  v_ret    record;
  v_i      int;
  v_base   numeric;
  v_equip  record;
begin
  if exists (select 1 from auth.users where email not like '%@exemple.test') then
    raise notice 'Catalogue démo ignoré : la base contient des comptes réels.';
    return;
  end if;
  if exists (select 1 from public.brands where name = 'Petit Nuage') then
    raise notice 'Catalogue démo déjà présent.';
    return;
  end if;

  -- Compte administrateur de test
  if not exists (select 1 from auth.users where id = v_admin) then
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values (
      '00000000-0000-0000-0000-000000000000', v_admin, 'authenticated', 'authenticated', 'admin@exemple.test',
      extensions.crypt('Admin-demo-2026', extensions.gen_salt('bf')), now(),
      '{"provider": "email", "providers": ["email"]}', '{"display_name": "Admin (démo)"}', now(), now(),
      '', '', '', '');
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (v_admin::text, v_admin,
            jsonb_build_object('sub', v_admin::text, 'email', 'admin@exemple.test', 'email_verified', true),
            'email', now(), now(), now());
  end if;
  update public.profiles set is_admin = true where id = v_admin;

  insert into public.brands (name) values
    ('Petit Nuage'), ('Bulle Douce'), ('Coton Lune'), ('Roule Bébé'), ('Cocon Route'), ('Doux Rêves');
  insert into public.retailers (name) values
    ('Boutique Lilas'), ('Hyper Prairie'), ('Pharmacie du Parc'), ('Bébé Express');

  -- Couches : 3 marques × 5 tailles, 4 enseignes (prix inventés, déterministes)
  select id into v_cat from public.product_categories where slug = 'couches';
  for v_brand in
    select b.id, b.name, row_number() over (order by b.name) as n
      from public.brands b where b.name in ('Petit Nuage', 'Bulle Douce', 'Coton Lune')
  loop
    for v_size in
      select * from (values
        ('T1', 2.0, 5.0, 44), ('T2', 3.0, 6.0, 58), ('T3', 5.0, 9.0, 52), ('T4', 8.0, 14.0, 46), ('T5', 11.0, 16.0, 40)
      ) as s(label, wmin, wmax, units)
    loop
      insert into public.products (category_id, brand_id, name, range_name, size_label, weight_min_kg, weight_max_kg,
                                   units_per_pack, source, is_demo, last_verified_at)
      values (v_cat, v_brand.id, 'Couches ' || v_brand.name, case v_brand.n when 1 then 'Essentiel' when 2 then 'Peau sensible' else 'Nuit' end,
              v_size.label, v_size.wmin + (v_brand.n - 2) * 0.5, v_size.wmax + (v_brand.n - 2) * 0.5,
              v_size.units + (v_brand.n - 2) * 4, 'Données fictives de démonstration', true, now())
      returning id into v_prod;

      v_base := round((v_size.units + (v_brand.n - 2) * 4) * (0.21 + v_brand.n * 0.035), 2);
      v_i := 0;
      for v_ret in select id, name from public.retailers order by name loop
        v_i := v_i + 1;
        insert into public.product_offers (product_id, retailer_id, price_eur, promo_price_eur, shipping_eur, availability, is_demo)
        values (
          v_prod, v_ret.id,
          round(v_base * (0.92 + v_i * 0.04), 2),
          case when (v_i + v_brand.n) % 4 = 0 then round(v_base * (0.92 + v_i * 0.04) * 0.85, 2) end,
          case v_ret.name when 'Bébé Express' then 4.90 when 'Pharmacie du Parc' then null else 0 end,
          case when (v_i * 3 + v_brand.n + length(v_size.label)) % 11 = 0 then 'out_of_stock'
               when (v_i + v_brand.n) % 5 = 0 then 'limited' else 'in_stock' end,
          true);
      end loop;
    end loop;
  end loop;

  -- Équipements, avec leurs caractéristiques de sécurité (valeurs inventées)
  for v_equip in
    select * from (values
      ('poussettes', 'Roule Bébé', 'Poussette Balade', 289.00, '[["Norme","EN 1888"],["Âge","Dès la naissance (nacelle)"],["Poids","8,9 kg"],["Pliage","Une main"],["Harnais","5 points"]]'),
      ('poussettes', 'Cocon Route', 'Poussette Citadine', 219.00, '[["Norme","EN 1888"],["Âge","Dès 6 mois"],["Poids","6,8 kg"],["Pliage","Compact"],["Harnais","5 points"]]'),
      ('poussettes', 'Doux Rêves', 'Poussette Tout-terrain', 359.00, '[["Norme","EN 1888"],["Âge","Dès la naissance"],["Poids","11,2 kg"],["Pliage","Deux mains"],["Harnais","5 points"]]'),
      ('sieges-auto', 'Cocon Route', 'Siège Coquille i-Size', 179.00, '[["Norme","R129 (i-Size)"],["Taille de l''enfant","40 à 87 cm"],["Fixation","Isofix + jambe de force"],["Sens","Dos à la route"]]'),
      ('sieges-auto', 'Roule Bébé', 'Siège Évolutif i-Size', 249.00, '[["Norme","R129 (i-Size)"],["Taille de l''enfant","40 à 105 cm"],["Fixation","Isofix"],["Sens","Dos à la route jusqu''à 105 cm"]]'),
      ('sieges-auto', 'Doux Rêves', 'Siège Rehausseur', 89.00, '[["Norme","R129 (i-Size)"],["Taille de l''enfant","100 à 150 cm"],["Fixation","Ceinture du véhicule"],["Sens","Face à la route"]]'),
      ('lits-bebe', 'Doux Rêves', 'Lit à barreaux 60 × 120', 199.00, '[["Norme","EN 716"],["Dimensions du matelas","60 × 120 cm"],["Hauteurs de sommier","3"],["Matériau","Hêtre massif"]]'),
      ('lits-bebe', 'Bulle Douce', 'Lit parapluie', 79.00, '[["Norme","EN 716"],["Dimensions du matelas","60 × 120 cm"],["Hauteurs de sommier","1"],["Matériau","Aluminium et tissu"]]'),
      ('chaises-hautes', 'Petit Nuage', 'Chaise haute évolutive', 149.00, '[["Norme","EN 14988"],["Âge","Dès 6 mois"],["Harnais","5 points"],["Réglages","7 hauteurs"]]'),
      ('chaises-hautes', 'Coton Lune', 'Chaise haute pliante', 69.00, '[["Norme","EN 14988"],["Âge","Dès 6 mois"],["Harnais","3 points"],["Réglages","3 hauteurs"]]'),
      ('porte-bebes', 'Bulle Douce', 'Porte-bébé physiologique', 119.00, '[["Norme","EN 13209-2"],["Poids admis","3,5 à 15 kg"],["Positions","Ventrale, dorsale"]]'),
      ('porte-bebes', 'Coton Lune', 'Écharpe de portage', 59.00, '[["Norme","EN 13209-2"],["Poids admis","3,5 à 15 kg"],["Positions","Ventrale, hanche, dorsale"]]')
    ) as e(slug, brand, name, price, attrs)
  loop
    insert into public.products (category_id, brand_id, name, source, is_demo, last_verified_at)
    values ((select id from public.product_categories where slug = v_equip.slug),
            (select id from public.brands where name = v_equip.brand),
            v_equip.name, 'Données fictives de démonstration', true, now())
    returning id into v_prod;
    insert into public.product_attributes (product_id, key, value, sort_order)
    select v_prod, a->>0, a->>1, (o - 1)::smallint
      from jsonb_array_elements(v_equip.attrs::jsonb) with ordinality as t(a, o);
    v_i := 0;
    for v_ret in select id, name from public.retailers where name <> 'Pharmacie du Parc' order by name loop
      v_i := v_i + 1;
      insert into public.product_offers (product_id, retailer_id, price_eur, promo_price_eur, shipping_eur, availability, is_demo)
      values (v_prod, v_ret.id, round(v_equip.price * (0.94 + v_i * 0.03), 2),
              case when v_i = 2 and v_equip.price > 150 then round(v_equip.price * 0.88, 2) end,
              case v_ret.name when 'Bébé Express' then 9.90 else 0 end, 'in_stock', true);
    end loop;
  end loop;

  -- Promotions : en cours, une expirée et une à venir (masquées aux parents)
  insert into public.promotions (retailer_id, product_id, title, category, original_price_eur, promo_price_eur,
                                 starts_on, ends_on, conditions, is_demo)
  values
    ((select id from public.retailers where name = 'Hyper Prairie'), null, 'Couches Coton Lune : le 2e paquet à −40 %', 'diapers', 39.90, 31.92, v_today - 3, v_today + 1, 'Prix moyen par paquet pour 2 paquets achetés. Offre fictive.', true),
    ((select id from public.retailers where name = 'Boutique Lilas'), null, 'Lingettes à l''eau, lot de 12', 'wipes', 21.60, 15.90, v_today - 1, v_today + 6, 'Offre fictive de démonstration.', true),
    ((select id from public.retailers where name = 'Bébé Express'), (select id from public.products where name = 'Poussette Citadine'), 'Poussette Citadine Cocon Route', 'strollers', 219.00, 175.20, v_today - 5, v_today + 12, 'Livraison 9,90 €. Offre fictive.', true),
    ((select id from public.retailers where name = 'Pharmacie du Parc'), null, 'Crème pour le change, format familial', 'hygiene', 12.50, 9.90, v_today, v_today + 20, null, true),
    ((select id from public.retailers where name = 'Hyper Prairie'), null, 'Bodys coton bio, lot de 5', 'clothing', 29.90, 19.90, v_today - 2, v_today + 9, 'Tailles 1 à 18 mois. Offre fictive.', true),
    ((select id from public.retailers where name = 'Boutique Lilas'), null, 'Hochets en bois, coffret de 3', 'toys', 24.00, 18.00, v_today - 10, v_today + 2, null, true),
    ((select id from public.retailers where name = 'Hyper Prairie'), null, 'Promotion terminée (exemple)', 'diapers', 30.00, 24.00, v_today - 20, v_today - 1, null, true),
    ((select id from public.retailers where name = 'Bébé Express'), null, 'Promotion à venir (exemple)', 'equipment', 80.00, 60.00, v_today + 5, v_today + 15, null, true);

  raise notice 'Catalogue de démonstration créé (admin@exemple.test).';
end
$catalog$;

-- =============================================================================
-- Stocks, liste de courses et budget du foyer démo (phase 4). Montants fictifs.
-- Le stock de couches reprend les changes déjà enregistrés, puis est déduit
-- automatiquement à chaque nouveau change. Mêmes garde-fous.
-- =============================================================================
do $stock$
declare
  v_user   uuid := 'de300000-0000-4000-8000-000000000001';
  v_house  uuid;
  v_today  date := (now() at time zone 'Europe/Paris')::date;
  v_month  date := date_trunc('month', (now() at time zone 'Europe/Paris'))::date;
  v_couches uuid;
  v_lingettes uuid;
  v_lait   uuid;
  v_i      int;
begin
  if exists (select 1 from auth.users where email not like '%@exemple.test') then
    raise notice 'Stocks démo ignorés : la base contient des comptes réels.';
    return;
  end if;
  select household_id into v_house from public.household_members where user_id = v_user;
  if v_house is null then
    raise notice 'Stocks démo ignorés : compte démo absent.';
    return;
  end if;
  if exists (select 1 from public.inventories where household_id = v_house) then
    raise notice 'Stocks démo déjà présents.';
    return;
  end if;

  insert into public.inventories (household_id, name, category, unit, size_label)
  values (v_house, 'Couches Petit Nuage', 'diapers', 'couches', 'T3') returning id into v_couches;
  insert into public.inventories (household_id, name, category, unit)
  values (v_house, 'Lingettes à l''eau', 'wipes', 'lingettes') returning id into v_lingettes;
  insert into public.inventories (household_id, name, category, unit)
  values (v_house, 'Lait infantile 1er âge', 'formula', 'boîtes') returning id into v_lait;

  -- Couches : 110 au départ (il en reste environ 5 jours : alerte « à racheter bientôt »), puis un retrait par change déjà enregistré
  insert into public.inventory_movements (household_id, inventory_id, kind, quantity, occurred_at, note)
  values (v_house, v_couches, 'initial', 110, now() - interval '15 days', 'Quantité de départ');
  insert into public.inventory_movements (household_id, inventory_id, kind, quantity, occurred_at, baby_event_id)
  select v_house, v_couches, 'consumption', -1, e.started_at, e.id
    from public.baby_events e
   where e.household_id = v_house and e.type = 'diaper';
  update public.inventories set deduct_on_diaper_change = true where id = v_couches;

  -- Lingettes : 216 au départ, une dizaine par jour
  insert into public.inventory_movements (household_id, inventory_id, kind, quantity, occurred_at, note)
  values (v_house, v_lingettes, 'initial', 216, now() - interval '15 days', 'Quantité de départ');
  for v_i in 1..14 loop
    insert into public.inventory_movements (household_id, inventory_id, kind, quantity, occurred_at, note)
    values (v_house, v_lingettes, 'consumption', -10, now() - make_interval(days => v_i), 'Utilisation');
  end loop;

  -- Lait : 4 boîtes au départ, 3 terminées
  insert into public.inventory_movements (household_id, inventory_id, kind, quantity, occurred_at, note)
  values (v_house, v_lait, 'initial', 4, now() - interval '15 days', 'Quantité de départ'),
         (v_house, v_lait, 'consumption', -1, now() - interval '11 days', 'Boîte terminée'),
         (v_house, v_lait, 'consumption', -1, now() - interval '6 days', 'Boîte terminée'),
         (v_house, v_lait, 'consumption', -1, now() - interval '1 day', 'Boîte terminée');

  -- Budget : mois en cours et mois précédent (enseignes fictives)
  insert into public.budgets (household_id, month, amount_eur)
  values (v_house, v_month, 250), (v_house, (v_month - interval '1 month')::date, 250);

  insert into public.expenses (household_id, spent_on, description, category, quantity, amount_eur, retailer_name, saving_eur)
  values
    (v_house, greatest(v_month, v_today - 1), 'Couches Petit Nuage T3 (2 paquets)', 'diapers', 2, 25.80, 'Hyper Prairie', 3.10),
    (v_house, greatest(v_month, v_today - 3), 'Lait infantile 1er âge', 'food', 2, 31.90, 'Pharmacie du Parc', 0),
    (v_house, greatest(v_month, v_today - 6), 'Body manches longues (lot de 3)', 'clothing', 1, 18.50, 'Boutique Lilas', 4.00),
    (v_house, greatest(v_month, v_today - 8), 'Crème pour le change', 'hygiene', 1, 6.40, 'Pharmacie du Parc', 0),
    (v_house, (v_month - interval '1 month')::date + 4, 'Couches Petit Nuage T2 (3 paquets)', 'diapers', 3, 36.90, 'Hyper Prairie', 5.20),
    (v_house, (v_month - interval '1 month')::date + 12, 'Transat', 'equipment', 1, 59.00, 'Bébé Express', 10.00),
    (v_house, (v_month - interval '1 month')::date + 20, 'Lait infantile 1er âge', 'food', 3, 47.85, 'Pharmacie du Parc', 0);

  -- Liste de courses partagée
  insert into public.shopping_list_items (household_id, label, quantity, done_at)
  values (v_house, 'Coton démaquillant bébé', '1 paquet', null),
         (v_house, 'Sérum physiologique', '1 boîte', null),
         (v_house, 'Bavoirs', '2', now() - interval '1 day');

  raise notice 'Stocks, courses et budget démo créés.';
end
$stock$;

-- =============================================================================
-- Santé, calendrier et tâches du foyer démo (phase 5). Tout est FICTIF :
-- aucune donnée médicale réelle. Pas de document (fichier) dans le jeu démo.
-- =============================================================================
do $family$
declare
  v_user   uuid := 'de300000-0000-4000-8000-000000000001';
  v_baby   uuid := 'de300000-0000-4000-8000-0000000000b1';
  v_house  uuid;
  v_today  date := (now() at time zone 'Europe/Paris')::date;
  v_rdv    uuid;
  paris    constant text := 'Europe/Paris';
begin
  if exists (select 1 from auth.users where email not like '%@exemple.test') then
    raise notice 'Santé démo ignorée : la base contient des comptes réels.';
    return;
  end if;
  select household_id into v_house from public.household_members where user_id = v_user;
  if v_house is null or not exists (select 1 from public.babies where id = v_baby) then
    raise notice 'Santé démo ignorée : compte démo absent.';
    return;
  end if;
  if exists (select 1 from public.appointments where household_id = v_house)
     or exists (select 1 from public.medical_records where household_id = v_house) then
    raise notice 'Santé et calendrier démo déjà présents.';
    return;
  end if;

  insert into public.medical_records (household_id, baby_id, kind, title, details, occurred_on, status)
  values
    (v_house, v_baby, 'vaccination', 'Vaccins des 2 mois (exemple)', 'Saisie fictive de démonstration.', v_today - 14, 'done'),
    (v_house, v_baby, 'vaccination', 'Vaccins des 4 mois (exemple)', null, v_today + 47, 'planned'),
    (v_house, v_baby, 'medication', 'Vitamine D (exemple)', 'Exemple de traitement quotidien, sans valeur médicale.', v_today - 70, 'active'),
    (v_house, v_baby, 'note', 'Questions pour le prochain rendez-vous (exemple)', 'Sommeil, reflux, diversification : exemples de questions.', v_today - 2, null);

  insert into public.appointments (id, household_id, baby_id, title, kind, starts_at, location, notes)
  values (gen_random_uuid(), v_house, v_baby, 'Visite chez le pédiatre (exemple)', 'medical',
          ((v_today + 2 + time '10:30') at time zone paris), 'Cabinet fictif', null)
  returning id into v_rdv;
  insert into public.reminders (household_id, appointment_id, title, remind_at)
  values (v_house, v_rdv, 'Rappel : Visite chez le pédiatre (exemple)', ((v_today + 1 + time '10:30') at time zone paris));

  insert into public.appointments (household_id, baby_id, title, kind, starts_at, ends_at, location)
  values
    (v_house, v_baby, 'Pesée à la PMI (exemple)', 'pmi', ((v_today + 9 + time '14:00') at time zone paris),
     ((v_today + 9 + time '14:30') at time zone paris), 'PMI du quartier (fictive)'),
    (v_house, null, 'Visite de la crèche (exemple)', 'daycare', ((v_today - 5 + time '17:30') at time zone paris), null, null),
    (v_house, v_baby, 'Vaccins des 4 mois (exemple)', 'vaccination', ((v_today + 47 + time '09:15') at time zone paris), null, 'Cabinet fictif');

  insert into public.reminders (household_id, title, remind_at)
  values (v_house, 'Commander le lait infantile (exemple)', ((v_today + time '08:00') at time zone paris));

  insert into public.family_tasks (household_id, title, assigned_to, due_on, done_at)
  values
    (v_house, 'Préparer le sac pour la crèche', v_user, v_today + 3, null),
    (v_house, 'Envoyer l''attestation à la mutuelle', null, v_today - 1, null),
    (v_house, 'Ranger les vêtements de naissance', v_user, null, now() - interval '2 days');

  raise notice 'Santé, calendrier et tâches démo créés.';
end
$family$;

-- =============================================================================
-- Stock de lait maternel du foyer démo (phase 6), fictif.
-- =============================================================================
do $milk$
declare
  v_user   uuid := 'de300000-0000-4000-8000-000000000001';
  v_house  uuid;
  v_stock  uuid;
begin
  if exists (select 1 from auth.users where email not like '%@exemple.test') then
    raise notice 'Lait démo ignoré : la base contient des comptes réels.';
    return;
  end if;
  select household_id into v_house from public.household_members where user_id = v_user;
  if v_house is null then
    raise notice 'Lait démo ignoré : compte démo absent.';
    return;
  end if;
  if exists (select 1 from public.breast_milk_stocks where household_id = v_house) then
    raise notice 'Lait démo déjà présent.';
    return;
  end if;
  insert into public.breast_milk_stocks (household_id, volume_ml, pumped_at, storage)
  values (v_house, 120, now() - interval '30 hours', 'fridge') returning id into v_stock;
  insert into public.breast_milk_movements (household_id, stock_id, kind, delta_ml, occurred_at)
  values (v_house, v_stock, 'use', -40, now() - interval '6 hours');
  insert into public.breast_milk_stocks (household_id, volume_ml, pumped_at, storage)
  values (v_house, 90, now() - interval '5 hours', 'fridge'),
         (v_house, 150, now() - interval '12 days', 'freezer'),
         (v_house, 150, now() - interval '20 days', 'freezer');
  raise notice 'Lait démo créé.';
end
$milk$;
