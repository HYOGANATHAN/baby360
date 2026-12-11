# Baby 360 — avancement et backlog

Légende : [x] fait et testé · [ ] à faire

## Phase 1 — socle (terminée le 11/12/2026)

- [x] Inspection de l'environnement (Node 26, npm, Git, Docker)
- [x] Vérification des connexions : **GitHub et Supabase non connectés** (voir ci-dessous)
- [x] Projet Next.js 16 + TypeScript + Tailwind 4 + shadcn/ui + dépendances
- [x] Design system : palette, jetons, composants adaptés au tactile (44 px)
- [x] Coquille : menu latéral (ordinateur), barre inférieure (mobile), écrans futurs marqués « Bientôt »
- [x] 7 migrations SQL : 28 tables, 3 vues, triggers, RPC du foyer
- [x] RLS et privilèges ; 52 tests de sécurité en base (`npm run test:db`)
- [x] Authentification : inscription, confirmation e-mail, connexion, mot de passe oublié / nouveau, déconnexion
- [x] Protection des routes (proxy + DAL) et de l'espace admin
- [x] Paramètres : prénom, nom du foyer, membres
- [x] Tests : 21 unitaires (Vitest), 14 navigateur (Playwright, ordinateur + mobile), build, lint, types
- [x] Documentation (README, PRD, MVP, ARCHITECTURE, DATABASE, SECURITY, TASKS), `.env.example`

### Connexions à faire par vous

- **Supabase** : aucun projet relié (pas de CLI Supabase installé, pas de connecteur). Suivre le README (local avec Docker ou projet gratuit en ligne). Le parcours connecté (inscription réelle, e-mail de confirmation) n'a donc **pas encore été testé de bout en bout**.
- **GitHub** : le connecteur GitHub de Claude renvoie une erreur d'authentification et `gh` n'est pas installé. Le dépôt Git est local. Pour publier : créer un dépôt vide sur GitHub, puis `git remote add origin <url>` et `git push -u origin main` depuis votre terminal.

## Phase 2 — profil bébé et suivi

- [x] Création / modification du profil bébé, plusieurs bébés par foyer, choix du bébé suivi
- [x] Saisie rapide des 10 types d'activités, chronomètres tétée et sommeil partagés (un seul en cours par type)
- [x] Historique par jour avec modification et suppression
- [x] Tableau de bord réel : dernier repas, repas, sommeil et couches du jour, chronomètres, saisie rapide
- [x] Statistiques jour / 7 jours / 30 jours (Recharts, vue tableau), courbes de croissance et saisie des mesures
- [x] Temps réel entre les deux parents (Supabase Realtime, filtré par foyer, droits RLS appliqués)
- [x] Jeu de démonstration `supabase/seed.sql` : compte, foyer et bébé fictifs, 14 jours d'activités (pile locale uniquement)
- [x] Fonctions pures testées : âge, fuseau de Paris, durées, saisie, agrégats
- [x] Tests e2e connectés contre la pile Supabase locale (ordinateur et mobile)

Reporté :

- Photo du bébé (bucket `baby-photos`) → phase 5, avec les documents
- Alertes du tableau de bord (stock bas, rappels) → phases 4 et 5
- Courbes de référence OMS : non incluses (données de référence à sourcer et valider)

## Phase 3 — achats

- [x] Comparateur de couches : prix par couche et livré par couche, filtre par taille avec taille conseillée selon le dernier poids du bébé, toutes les offres en tableau, favoris
- [x] Comparateur d'équipements : tableau de caractéristiques côte à côte, classement alphabétique et rappel des normes pour les équipements de sécurité, favoris
- [x] Promotions : en cours seulement (RLS + date de Paris), filtres catégorie et enseigne, tri par fin ou réduction, favoris
- [x] Administration : marques, enseignes, produits (caractéristiques), offres, promotions ; doublons refusés ; 404 pour les autres comptes
- [x] Catalogue fictif de démonstration et compte administrateur de test (pile locale)
- [x] Page 404 en français
- [x] Tests : 14 unitaires, 2 en base, 10 navigateur (ordinateur et mobile)

Hors périmètre : relevé automatique des prix chez de vrais marchands (aucune donnée réelle n'est collectée).

## Phase 4 — logistique

- [ ] Stocks : déduction automatique à chaque change, autonomie en jours, alertes
- [ ] Liste de courses depuis les alertes
- [ ] Budget mensuel, dépenses, économies réelles

## Phase 5 — santé et famille

- [ ] Dossier de santé, documents (envoi dans `medical-documents`)
- [ ] Calendrier, rappels
- [ ] Invitation du second parent depuis l'interface, retrait d'un membre
- [ ] Tâches partagées

## Phase 6 — finition

- [ ] Export et suppression du compte (RGPD), politique de confidentialité
- [ ] Audit d'accessibilité (axe), performance, en-têtes de sécurité
- [ ] Tests e2e complets, déploiement (Vercel ou équivalent, offre gratuite)
