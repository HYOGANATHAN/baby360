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

## Tables (28)

**Foyer** : `profiles`, `households`, `household_members`, `household_invitations`, `audit_logs`.
**Suivi** : `babies`, `baby_events`, `growth_records`, `breast_milk_stocks`, `breast_milk_movements`.
**Santé et calendrier** : `medical_records`, `medical_documents`, `appointments`, `reminders`.
**Catalogue** : `brands`, `retailers`, `product_categories`, `products`, `product_attributes`, `product_offers`, `promotions`, `favorites`.
**Logistique et famille** : `inventories`, `inventory_movements`, `expenses`, `budgets`, `shopping_list_items`, `family_tasks`.

Vues (`security_invoker`, donc soumises à RLS) : `offer_prices`, `inventory_levels`, `breast_milk_stock_levels`.

## Modèle d'accès

- Chaque table « du foyer » porte `household_id`. Les politiques s'écrivent `household_id in (select public.my_household_ids())`.
- Les liens entre tables du foyer utilisent des **clés étrangères composites** `(id, household_id)` : impossible de rattacher une activité au bébé d'un autre foyer, même en trichant sur `household_id`.
- `created_by` est imposé par trigger (`auth.uid()`), jamais par le client.
- Le catalogue est lisible par tout compte connecté (éléments actifs) et modifiable seulement par un admin (`profiles.is_admin`).
- Les favoris sont personnels (`user_id = auth.uid()`).
- Le rôle `anon` n'a aucun droit.

## Règles métier garanties par la base

| Règle | Mécanisme |
| --- | --- |
| Un profil et un foyer créés à l'inscription | trigger `handle_new_user` sur `auth.users` |
| Deux parents maximum, invitations en attente comprises | trigger `enforce_household_capacity` + contrôle dans `create_household_invitation` |
| Jeton d'invitation jamais stocké en clair | seul le SHA-256 est enregistré ; colonne `token_hash` illisible par les clients |
| Invitation liée à l'adresse invitée, usage unique, 7 jours | `accept_household_invitation` |
| Valeurs d'activité plausibles (biberon 1–400 ml, sommeil ≤ 16 h, température 34–43 °C…) | contrainte `baby_event_data_is_valid` |
| Un seul chronomètre en cours par bébé et par type | index unique partiel |
| Saisie rejouée sans doublon | unique `(household_id, client_id)` |
| Un change ne déduit le stock qu'une fois ; supprimer le change corrige le stock | `inventory_movements.baby_event_id` unique, `on delete cascade` |
| Lait maternel : pas d'utilisation au-delà du restant | trigger sur `breast_milk_movements` |
| Promotions expirées masquées | politique RLS sur les dates |
| Prix par couche, prix livré | vue `offer_prices` |
| Document ≤ 10 Mo, PDF ou image, rangé dans le dossier du foyer | contraintes `medical_documents` + politiques Storage |
| Historique des modifications et suppressions | trigger `audit_row_change` → `audit_logs` |

## Tester

```powershell
npm run test:db
```

Crée un conteneur Docker `baby360-db-test` (image Postgres de Supabase), applique les migrations, lance `supabase/tests/rls_test.sql` (52 vérifications, dans une transaction annulée), puis supprime le conteneur. Aucune base existante n'est touchée.

Limite : l'image seule ne contient pas les tables de Supabase Storage ; les politiques de stockage ne sont donc testées que sur un vrai projet Supabase (local ou en ligne).

## Types TypeScript

`types/database.ts` est écrit à la main pour les tables utilisées en phase 1. Une fois le CLI disponible : `npx supabase gen types typescript --local > types/database.ts`.

## Données de démonstration

Le jeu de démonstration (`supabase/seed.sql` : catalogue fictif marqué `is_demo`, foyer et bébé fictifs) sera écrit en phase 2 avec les premiers écrans qui l'affichent.
