# Baby 360 — architecture

## Vue d'ensemble

```
Navigateur ──► proxy.ts (rafraîchit la session, redirige les visiteurs)
            ──► Server Components / Server Actions (Next.js 16)
                   └─ lib/auth/dal.ts  ← vérifie la session à chaque requête
                   └─ lib/supabase/server.ts (session de l'utilisateur)
                          └─► Supabase : PostgreSQL + RLS, Auth, Storage, Realtime
```

Toutes les requêtes à la base partent **avec la session de l'utilisateur** et la clé publiable : c'est PostgreSQL (RLS, contraintes, triggers) qui décide de ce qui est permis. Aucune clé secrète (`service_role`) n'est utilisée par l'application.

## Trois niveaux de contrôle

1. **proxy.ts** — vérification optimiste : un visiteur non connecté est renvoyé vers `/connexion?next=…` ; un connecté qui ouvre `/connexion` va au tableau de bord. Sans variables Supabase, tout renvoie vers `/configuration`.
2. **lib/auth/dal.ts** — chaque page et chaque Server Action privée appelle `requireUser()`, `getAppContext()` ou `requireAdmin()`. Le jeton est vérifié (`getClaims`) et le rôle admin est relu en base.
3. **Base de données** — RLS sur les 28 tables, privilèges par colonne, contraintes et triggers (voir [DATABASE.md](DATABASE.md)).

## Arborescence

| Dossier | Rôle |
| --- | --- |
| `app/(auth)/` | Connexion, inscription, mot de passe oublié ; `actions.ts` contient les Server Actions d'authentification |
| `app/(app)/` | Application privée : coquille (menu, barre mobile), tableau de bord, profil bébé (`bebe/`), suivi (`suivi/`), statistiques, comparateur (couches, `equipements/`), promotions, favoris (action), stocks (`courses/`), budget, santé (`documents/`, ouverture d'un document par route), calendrier, famille, paramètres, admin (vue d'ensemble, `produits/`, `promotions/`, `marques/`, `utilisateurs/`, `donnees/` : console des comptes et des tables, via les fonctions SQL `admin_*`) |
| `app/auth/confirm/` | Route des liens reçus par e-mail (PKCE ou `token_hash`) |
| `app/configuration/` | Page affichée tant que Supabase n'est pas configuré |
| `components/ui/` | Composants shadcn/ui (Base UI), adaptés : hauteur 44 px, coins arrondis |
| `components/forms/`, `layout/`, `brand/` | Composants propres à Baby 360 |
| `components/health/`, `calendar/`, `family/` | Formulaires et listes du dossier de santé, des documents, du calendrier, des invitations et des tâches |
| `app/(auth)/rejoindre/` | Acceptation d'une invitation (publique : lit le jeton dans le fragment, le garde le temps de la connexion) |
| `components/stock/` | Cartes de stock et formulaires (achat, recomptage), liste de courses, formulaires de dépense et de budget |
| `components/forms/use-action-form.ts` | État partagé des formulaires : toast de succès, saisie conservée après une erreur |
| `components/catalog/` | Cartes de produit, filtres en liens, bouton favori, badges de disponibilité, liens marchands |
| `components/baby/`, `tracking/`, `stats/` | Sélecteur de bébé ; saisie, chronomètres, historique, temps réel ; graphiques Recharts et palette validée |
| `lib/time.ts`, `lib/baby/`, `lib/tracking/` | Fonctions pures : fuseau Europe/Paris, âge, schémas de saisie par type, agrégats statistiques ; `queries.ts` (serveur) lit les activités |
| `lib/stock.ts`, `lib/budget.ts` | Autonomie, état et alertes de stock ; mois, résumé du budget, répartition par catégorie (fonctions pures testées) |
| `lib/health.ts`, `lib/calendar.ts` | Type réel d'un fichier, tailles, échéances ; grille du mois, rappels, tri des tâches (fonctions pures testées) |
| `lib/milk.ts`, `lib/security-headers.ts`, `lib/rate-limit.ts` | Conservation du lait (fonctions pures testées), en-têtes de sécurité, limite de débit en base |
| `app/(legal)/` | Confidentialité et mentions légales (publiques) |
| `app/(app)/parametres/export/` | Export JSON (route GET) |
| `lib/storage.ts` | Envoi contrôlé, suppression et liens signés des fichiers du foyer |
| `lib/household/queries.ts` | Lectures du foyer : niveaux de stock, mouvements, liste de courses, dépenses, budget |
| `lib/catalog/` | Prix par couche et livré, meilleure offre, taille conseillée, promotions (expiration, tris) ; `queries.ts` lit le catalogue |
| `lib/auth/` | Routes publiques, redirections sûres, couche d'accès aux données |
| `lib/supabase/` | Clients navigateur et serveur, lecture des variables publiques |
| `lib/validation/` | Schémas Zod (messages en français) |
| `lib/navigation.ts` | Menu : 11 entrées sur ordinateur, 5 espaces sur mobile, phase de disponibilité |
| `supabase/migrations/` | Schéma SQL versionné |
| `supabase/tests/` | Tests SQL de sécurité |
| `tests/unit`, `tests/e2e` | Vitest, Playwright |
| `supabase/local/`, `supabase/seed.sql` | Pile Supabase locale (Docker Compose, Kong) et jeu de démonstration |
| `scripts/` | Démarrage de la pile locale, clé locale, génération des types, tests e2e |
| `types/database.ts` | Types générés depuis la base (`npm run types:gen`) ; `types/app.ts` pour les alias |

## Choix techniques

- **Cache Components (Next 16)** activé : la coquille de l'application est statique ; tout ce qui lit la session est rendu derrière un `<Suspense>` (voir `app/(app)/layout.tsx` et `loading.tsx`).
- **Formulaires** : Server Actions + `useActionState` + Zod ; ils fonctionnent sans JavaScript et réaffichent les erreurs par champ.
- **Redirections** : `safeRedirectPath` n'accepte que des chemins internes (pas de redirection ouverte).
- **Design system** : jetons dans `app/globals.css`. Le sauge #87B5A2 sert aux fonds ; les boutons utilisent #487D69 pour un contraste AA avec le blanc. États de stock : `ok`, `warn`, `low`.
- **Menu progressif** : les écrans d'une phase future sont visibles mais sans lien, marqués « Bientôt » (pas de bouton décoratif).
- **Temps réel** : `RealtimeRefresh` s'abonne aux changements de `baby_events` et `growth_records` du foyer (le jeton de session est transmis avant l'abonnement, sinon le serveur refuse le canal), puis rafraîchit la page serveur. Les droits RLS filtrent aussi le flux.
- **Heures** : tout est saisi et affiché en heure de Paris (`lib/time.ts`), quel que soit le fuseau du serveur ; une journée va de minuit à minuit, heure de Paris, et le sommeil qui passe minuit est réparti sur les deux jours.
- **Saisie hors ligne rejouée** : chaque saisie porte un `client_id` ; un doublon (même foyer, même `client_id`) est traité comme un succès.
- **Graphiques** : un axe par graphique, légende dès deux séries, vue tableau, palette vérifiée (daltonisme, contraste). Les constantes partagées entre serveur et client vivent hors des modules `"use client"`.
- **Filtres en liens** : comparateurs et promotions filtrent par l'adresse (`?taille=T3&tri=livre`), sans JavaScript, partageables.
- **Sécurité avant le prix** : un équipement de catégorie `is_safety_critical` est classé par ordre alphabétique, jamais « meilleur » sur le seul prix, avec un rappel des normes à vérifier.
- **Formulaires d'administration** : remontés après chaque envoi pour reprendre la saisie (listes déroulantes comprises) après une erreur.
- **Stock = somme de mouvements** : départ, achats, consommations, recomptages. Aucune quantité n'est modifiée à la main ; l'historique explique toujours le chiffre affiché.
- **Autonomie honnête** : sans consommation sur 14 jours, l'application affiche « Estimation indisponible » plutôt qu'un chiffre inventé.
