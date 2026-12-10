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

- [ ] Création / modification du profil bébé (photo dans `baby-photos`)
- [ ] Saisie rapide des 10 types d'activités, chronomètres tétée et sommeil
- [ ] Historique (timeline) avec modification et suppression
- [ ] Tableau de bord réel (dernier repas, sommeil du jour, couches, alertes)
- [ ] Statistiques jour / semaine / mois (Recharts), courbes de croissance
- [ ] Temps réel entre les deux parents
- [ ] Jeu de démonstration `supabase/seed.sql` (données fictives `is_demo`)
- [ ] Fonctions pures testées : âge, durées, agrégats
- [ ] Test e2e connecté (Supabase local)

## Phase 3 — achats

- [ ] Comparateur de couches (prix par couche, livré, par taille), favoris
- [ ] Comparateur d'équipements (critères de sécurité)
- [ ] Promotions (filtres, expiration)
- [ ] Administration du catalogue (formulaires)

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
