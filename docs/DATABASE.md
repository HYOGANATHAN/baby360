# Baby 360 — base de données

PostgreSQL 17 (Supabase). Schéma dans `supabase/migrations/`, appliqué dans l'ordre des noms de fichiers.

| Migration | Contenu |
| --- | --- |
| `…0100_core.sql` | Profils, foyers, membres, invitations, journal d'audit, fonctions d'aide, création automatique du foyer à l'inscription, RPC du foyer |
| `…0200_tracking.sql` | Bébés, activités (`baby_events`), croissance, lait maternel |
| `…0300_health_calendar.sql` | Dossier de santé, documents, rendez-vous, rappels |
| `…0400_catalog.sql` | Marques, enseignes, catégories, produits, attributs, offres, vue des prix, promotions, favoris |
| `…0500_stock_budget_family.sql` | Stocks et mouvements, dépenses, budgets, courses, tâches |
| `…0600_rls_policies.sql` | Privilèges, RLS, politiques, droits d'exécution des fonctions |
| `…0700_storage_realtime.sql` | Espaces de stockage privés et publication temps réel (si présents) |

Migration 0014 (`…20261216000100_care_directory.sql`) : annuaire de soins (voir plus bas). Migration 0015 (`…20261217000100_care_favorites.sql`) : lieux de soins en favori, d'abord personnels ; migration 0016 (`…20261218000100_household_care_favorites.sql`) : favoris de soins partagés par le foyer (les favoris de la 0015 y sont recopiés, puis `favorites` revient aux produits et promotions). Migration 0017 (`…20261219000100_document_imaging.sql`) : type de document `imaging` (radio, échographie), sans changer les données. Migration 0018 (`…20261220000100_household_roles.sql`) : rôles papa / maman / autre, droits on/off par domaine appliqués par RLS, foyer jusqu'à 8 membres ; les membres existants gardent tous leurs droits. Migration 0019 (`…20261221000100_household_relations.sql`) : liste des rôles (papa, maman, beau-parent, grands-parents, tante, oncle, frère ou sœur, marraine, parrain, nounou, baby-sitter, ami de la famille, autre) et prénom de la personne invitée. Migration 0020 (`…20261222000100_baby_rhythm.sql`) : `babies.feed_interval_min` et `babies.diaper_interval_min` (minutes, 60 à 360, vide = automatique) pour le compte à rebours du tableau de bord. Migration 0023 (`…20261225000100_bottle_timer.sql`) : chronomètre de biberon ; un biberon en cours n'a ni quantité ni fin (seul cas sans `volume_ml`), un seul par bébé (`baby_events_one_running_bottle`) ; à l'arrêt, quantité, type de lait et heure de fin. Un biberon saisi normalement reste sans fin, ou avec une fin si sa durée est donnée. Un biberon bu en plusieurs fois garde ses prises dans `data.prises` (liste `{ at, ml }`, 10 au plus) ; `volume_ml` est alors leur total (vérifié par l'application, pas de migration). Migration 0024 (`…20261226000100_treatments_formula_dates.sql`) : table `treatments` (médicament sur plusieurs jours : `starts_on`, `ends_on` facultatif, nombre de prises `morning` / `noon` / `evening` de 0 à 3, heures `morning_at` / `noon_at` / `evening_at`, 8 h, 12 h, 19 h par défaut ; RLS du domaine suivi, temps réel) ; une prise donnée est une activité `medication` avec `data.treatment_id`, `data.slot` et `data.count`. `inventories.expires_on` et `opened_on` (dates d'une boîte de lait en poudre), ajoutées en fin de la vue `inventory_levels`. Migration 0025 (`…20261227000100_treatment_photo.sql`) : `treatments.photo_path` (photo facultative du médicament, « <foyer>/<uuid>.<ext> » dans le bucket privé baby-photos) ; l'ordre des heures n'est vérifié qu'entre les moments utilisés. Migration 0029 (`…20261231000100_app_context.sql`) : `app_context()` (security invoker, RLS identique) renvoie en un seul appel le blocage éventuel, le foyer, le profil, les membres avec leur profil et les bébés, au lieu de quatre allers-retours ; sans foyer, `household_id` est vide et l'application le crée puis relit par l'ancien chemin, qui sert aussi tant que la migration n'est pas appliquée. Migration 0030 (`…20270101000100_brand_preferences.sql`) : `brand_preferences` (marque préférée du comparateur, une par foyer et par produit : `couches`, `lingettes`, `lait`, `biberons`, `serum` ; 1 à 40 caractères ; `updated_by` imposé par déclencheur ; RLS sur `my_household_ids()`, sans domaine). Migration 0031 (`…20270102000100_brand_preferences_multi.sql`) : `brand_preferences.brands` (liste de 1 à 3 marques, sans doublon ni marque vide, vérifiée par le déclencheur) remplace `brand` ; la marque déjà choisie est reprise ; rejouable. Migration 0027 (`…20261229000100_care_contacts.sql`) : `care_contacts` (soignants saisis à la main par le foyer : type pédiatre, médecin, pharmacie, PMI ou autre, nom, adresse, téléphone, e-mail vérifié, notes ; RLS domaine santé, auteur imposé, journal d'audit). Migration 0028 (`…20261230000100_formula_stock.sql`) : `inventories.deduct_on_bottle` et `ml_per_unit` (ml de biberon par boîte, 100 à 20 000) ; un seul stock de lait infantile déduit par foyer ; déclencheur `deduct_bottle_from_stock` (biberon de lait infantile terminé → mouvement `consumption` de −volume / ml_per_unit, mis à jour ou retiré si le biberon change) ; `inventory_movements.quantity` passe à 4 décimales ; `inventory_levels` expose les deux colonnes ; `sync_inventory_from_event` garde la déduction des biberons. Rapports envoyés par e-mail : fichiers PDF dans `medical-documents/<foyer>/envois/`, effacés après 7 jours au prochain envoi. Migration 0026 (`…20261228000100_push_notifications.sql`) : notifications. `push_subscriptions` (un appareil abonné par ligne : adresse du service de notification, clés publiques `p256dh` / `auth`, rappels `feed` / `diaper` / `medication` ; chacun ne voit, règle et supprime que les siens ; création seulement par `save_push_subscription()`, qui fait passer un appareil au compte qui s'y abonne). `push_sent` (journal des rappels envoyés, une clé par personne et par rappel, purgé après 3 jours ; aucune politique). Schéma `private` (hors API) : `push_cron` garde l'empreinte SHA-256 du secret de la tâche planifiée ; `push_tick_data(secret)`, `push_claim(secret, items, gone)` et `push_mark_sent(secret, ids)` n'ouvrent rien sans ce secret. La tâche pg_cron elle-même est dans `supabase/cron/rappels-notifications.sql` (pas une migration : elle contient l'adresse du site et lit le secret dans Vault). Migration 0021 (`…20261223000100_anonymous_trial.sql`) : essai sans compte (connexion anonyme de Supabase Auth) ; `is_anonymous_user()` lit le jeton ; un compte d'essai ne peut ni inviter (déclencheur sur `household_invitations`) ni envoyer de fichier (politiques restrictives sur `storage.objects`) ; `purge_anonymous_users(30)`, réservée à `service_role`, efface les essais sans activité depuis 30 jours.

## Tables (32)

**Foyer** : `profiles`, `households`, `household_members`, `household_invitations`, `audit_logs`.
**Suivi** : `babies`, `baby_events`, `growth_records`, `breast_milk_stocks`, `breast_milk_movements`.
**Santé et calendrier** : `medical_records`, `medical_documents`, `appointments`, `reminders`.
**Catalogue** : `brands`, `retailers`, `product_categories`, `products`, `product_attributes`, `product_offers`, `promotions`, `favorites`.
**Logistique et famille** : `inventories`, `inventory_movements`, `expenses`, `budgets`, `shopping_list_items`, `family_tasks`.
**Annuaire de soins (données publiques)** : `communes`, `care_places`, `care_sources`. **Favoris de soins du foyer** : `household_care_favorites`.

Vues (`security_invoker`, donc soumises à RLS) : `offer_prices`, `inventory_levels`, `breast_milk_stock_levels`.

## Modèle d'accès

- Chaque table « du foyer » porte `household_id`. Les politiques s'écrivent `household_id in (select public.my_household_ids())`.
- Les liens entre tables du foyer utilisent des **clés étrangères composites** `(id, household_id)` : impossible de rattacher une activité au bébé d'un autre foyer, même en trichant sur `household_id`.
- `created_by` est imposé par trigger (`auth.uid()`), jamais par le client.
- Le catalogue est lisible par tout compte connecté (éléments actifs) et modifiable seulement par un admin (`profiles.is_admin`).
- Les favoris de produits et de promotions sont personnels (`user_id = auth.uid()`) ; les lieux de soins favoris sont partagés par le foyer (`household_care_favorites`).
- Le rôle `anon` n'a aucun droit.

## Règles métier garanties par la base

| Règle | Mécanisme |
| --- | --- |
| Un profil et un foyer créés à l'inscription | trigger `handle_new_user` sur `auth.users` |
| 8 membres maximum, invitations en attente comprises | trigger `enforce_household_capacity` + contrôle dans `create_household_invitation` |
| Droits on/off par domaine (suivi, santé, calendrier, stocks, budget, tâches, gestion) ; le créateur du foyer a tout | colonne `household_members.permissions`, fonction `my_household_ids_for(domaine)` dans les politiques RLS de chaque table et des fichiers |
| Seul un membre « gestion » invite, retire ou règle les droits ; seul le créateur confie « gestion » ; personne ne règle ses propres droits | `create_household_invitation`, `update_household_member`, `remove_household_member` |
| Jeton d'invitation jamais stocké en clair | seul le SHA-256 est enregistré ; colonne `token_hash` illisible par les clients |
| Invitation liée à l'adresse invitée, usage unique, 7 jours | `accept_household_invitation` |
| Valeurs d'activité plausibles (biberon 1–400 ml, sommeil ≤ 16 h, température 34–43 °C…) | contrainte `baby_event_data_is_valid` |
| Un seul chronomètre en cours par bébé et par type | index unique partiel |
| Saisie rejouée sans doublon | unique `(household_id, client_id)` |
| Un change ne déduit le stock qu'une fois ; supprimer le change corrige le stock | `inventory_movements.baby_event_id` unique, `on delete cascade` |
| Lait maternel : pas d'utilisation au-delà du restant | trigger sur `breast_milk_movements` |
| Promotions expirées masquées | politique RLS sur les dates |
| Prix par couche, prix livré (livraison jamais supposée gratuite) | vue `offer_prices` ; même règle côté interface dans `lib/catalog/pricing.ts` |
| Une couche a toujours une taille et un nombre d'unités | trigger `check_diaper_product` (migration 0008) |
| Fichiers privés rangés dans le dossier du foyer (lecture, dépôt, remplacement, suppression) | politiques `storage.objects` (migrations 0007 et 0010), vérifiées entre deux foyers |
| Un seul foyer recréé même avec des requêtes simultanées | verrou transactionnel dans `ensure_household` (migration 0011) |
| Effacement du compte : foyer seul effacé en entier, foyer partagé transmis à l'autre parent ; auteurs des lignes passés à NULL | `delete_my_account()` et déclencheurs d'auteur corrigés (migration 0012) |
| Limitation de débit par utilisateur et par action | `consume_rate_limit()` sur `rate_limit_hits` (RLS sans politique : accès par la fonction seulement, migration 0012) |
| Purge du journal d'audit | `purge_audit_logs()` réservée à `service_role` (migration 0012) |
| Chaque change de couche retire une unité du stock suivi, une seule fois (saisie rejouée comprise) | trigger `deduct_diaper_from_stock` (migration 0009), exécuté avec les droits de l'utilisateur |
| Un seul stock déduit automatiquement par foyer, et seulement pour des couches | index unique partiel `inventories_one_auto_deduct`, contrainte `inventories_deduct_only_diapers` |
| Doublons de produit refusés ; une offre par enseigne et par produit | index unique `products_no_duplicate`, unique `(product_id, retailer_id)` |
| Catégories de référence (couches, lingettes, 5 catégories d'équipement de sécurité) | migration `20261212000100_catalog_reference.sql` |
| Document ≤ 10 Mo, PDF ou image, rangé dans le dossier du foyer | contraintes `medical_documents` + politiques Storage |
| Historique des modifications et suppressions | trigger `audit_row_change` → `audit_logs` |

## Tester

```powershell
npm run test:db
```

Crée un conteneur Docker `baby360-db-test` (image Postgres de Supabase), applique les migrations, lance `supabase/tests/rls_test.sql` (153 vérifications, dans une transaction annulée). Avant les migrations, `supabase/tests/auth_compat.sql` ajoute à l'image de test les colonnes que Supabase Auth crée en vrai (`banned_until`, `email_confirmed_at`), puis supprime le conteneur. Aucune base existante n'est touchée.

Limite : l'image seule ne contient pas les tables de Supabase Storage ; les politiques de stockage ne sont donc testées que sur un vrai projet Supabase (local ou en ligne).

## Types TypeScript

`types/database.ts` est généré depuis la base locale : `npm run types:gen` (conteneur `postgres-meta` temporaire). Les alias pratiques (`Baby`, `BabyEvent`…) sont dans `types/app.ts`.

## Pile locale

`npm run supabase:start` démarre `supabase/local/docker-compose.yml` (projet Docker `baby360-local`) : PostgreSQL Supabase, GoTrue, PostgREST, Realtime, Storage (fichiers sur le disque du conteneur) et Kong, liés à 127.0.0.1 seulement (API 54421, base 54422). Les jetons du conteneur Storage sont signés au démarrage et passés en variables d'environnement, jamais écrits sur disque. Le secret JWT est la valeur publique de développement du CLI Supabase : cette pile ne doit jamais être exposée ni utilisée en production. `-NoSeed` saute le jeu de démonstration. Les migrations appliquées sont notées dans `local_meta.applied_migrations` : relancer `start` n'applique que les nouvelles.

## Annuaire de soins (pédiatres, PMI, urgences)

Données **publiques** de l'État, sous Licence Ouverte 2.0, chargées par `npm run data:soins` (`scripts/import-care-data.mjs`) :

| Source | Fichier | Ce qui est gardé |
| --- | --- | --- |
| FINESS, ministère de la Santé (data.gouv.fr) | établissements géolocalisés `etalab-cs1100507` (48 Mo) | centres de PMI (catégorie 223) ; adresses, téléphones et coordonnées de tous les lieux FINESS (Lambert 93 et UTM d'outre-mer, convertis en WGS84 par `proj4`) |
| FINESS (data.gouv.fr) | flux ARHGOS `amm-arhgos-*.xml.gz` (1,6 Mo) | « Structure des urgences » actives, mention « Pédiatrique » (urgences pédiatriques) ou « Adulte et pédiatrique » (régime issu de la réforme de 2023) |
| FINESS (data.gouv.fr) | autorisations `etalab-cs1100503` (2,3 Mo) | SUP et SU de l'ancien régime, dont les dates de fin ne sont plus tenues à jour |
| Annuaire Santé RPPS, Agence du Numérique en Santé (data.gouv.fr) | `ps-libreacces-personne-activite.txt` (836 Mo, lu en continu, jamais stocké entier) | médecins, savoir-faire « Pédiatrie », exercice libéral, adresse en France |
| geo.api.gouv.fr | communes et arrondissements municipaux | nom, codes postaux, centre, population |

Les adresses des cabinets de pédiatrie sont géocodées par lots par le géocodeur de l'IGN (`data.geopf.fr`, résultat gardé si le score ≥ 0,5) ; sinon le cabinet est placé au centre de sa commune (`geo_precision = 'commune'`, signalé à l'écran). Aucune donnée d'utilisateur n'est envoyée. Fichiers téléchargés et géocodage gardés dans `.data-cache/` (ignoré par Git) : relancer l'import ne retélécharge rien ; `-- --refresh` force la mise à jour, `-- --no-load` produit seulement les CSV.

Résultat au 11/12/2026 : 3 298 pédiatres (267 au centre de leur commune), 971 PMI, 87 urgences pédiatriques, 573 urgences adultes et enfants, 35 014 communes et arrondissements.

L'import écrit `supabase/deploy/care-data/*.csv` puis remplace, dans une transaction, le contenu des trois tables de la pile locale (aucune autre table touchée). Sur un projet Supabase en ligne, charger ces CSV avec l'éditeur de tables ou `psql \copy` (voir DEPLOIEMENT.md).

Favoris : `household_care_favorites` (foyer, `created_by` imposé par la base ; ajout et retrait seulement, pas de modification ; unique par foyer et lieu). Les deux parents voient et retirent les mêmes favoris ; un autre foyer n'y a pas accès. Pas de clé étrangère vers `care_places` : l'import vide cette table, et un favori doit survivre ; le nom, copié de l'annuaire par le serveur au moment de l'ajout, permet d'afficher « n'est plus dans l'annuaire » si le lieu disparaît d'une mise à jour.

Recherche : `search_communes(texte)` (code postal ou début de nom normalisé, l'arrondissement avant la ville entière) et `search_care_places(lat, lon, rayon, types)`. Le rayon est limité à 5, 10, 15, 20 ou 30 km ; pré-filtre par cadre puis distance de haversine (à vol d'oiseau), sans PostGIS : environ 4 ms pour 30 km autour de Paris. Lecture pour tout compte connecté, rien pour `anon`, aucune écriture possible depuis l'application.

## Données de démonstration

`supabase/seed.sql` crée le compte `demo@exemple.test` (mot de passe de test `Demo-bebe-2026`), le foyer « Famille démo », le bébé fictif « Lou » (né il y a 75 jours), 14 jours d'activités générées et 6 mesures de croissance. Garde-fou : le script ne fait rien si la base contient un compte hors du domaine de test `exemple.test`, ni s'il a déjà été appliqué. Second bloc : le compte administrateur `admin@exemple.test` (mot de passe de test `Admin-demo-2026`) et un catalogue **inventé** marqué `is_demo` : 6 marques et 4 enseignes fictives, 15 paquets de couches (T1 à T5) et 12 équipements avec leurs caractéristiques, 96 offres et 8 promotions (6 en cours, 1 expirée, 1 à venir). Mêmes garde-fous. Troisième bloc : pour le foyer démo, 3 stocks (couches reprenant les changes déjà générés, lingettes, lait ; deux en alerte), un budget de 250 € sur deux mois, 7 dépenses et 3 articles de courses, tous fictifs. Cinquième bloc : 4 contenants de lait maternel. Quatrième bloc : dossier de santé, 4 rendez-vous, 2 rappels et 3 tâches, marqués « (exemple) » ; aucune donnée médicale réelle et aucun document.
