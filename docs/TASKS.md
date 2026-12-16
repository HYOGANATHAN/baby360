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

- [x] Stocks : déduction automatique à chaque change (un stock de couches suivi par foyer, déduction unique, corrigée si le change est modifié ou supprimé), autonomie en jours sur 14 jours, alertes (moins de 7 jours, moins de 3 jours, épuisé), achats, recomptage, historique
- [x] Liste de courses partagée (temps réel), suggestions depuis les alertes, sans doublon ; articles achetés supprimés après confirmation
- [x] Budget mensuel : dépenses (ajout, modification, suppression), budget du mois, reste ou dépassement, répartition par catégorie, économies réellement obtenues ; un achat avec montant alimente le budget
- [x] Alertes de stock sur le tableau de bord
- [x] Données de démonstration (stocks, courses, budget fictifs)
- [x] Tests : 8 unitaires, 6 en base, 6 navigateur (ordinateur et mobile)

Note : la liste de courses est un onglet de « Stocks » (`/stocks/courses`), pour garder les 11 entrées de menu prévues.

## Phase 5 — santé et famille

- [x] Dossier de santé par bébé : vaccins (fait / prévu), traitements (en cours / arrêté), allergies, notes ; ajout, modification, suppression
- [x] Documents : envoi réel dans le bucket privé `medical-documents` (service de stockage ajouté à la pile locale), type vérifié sur le contenu du fichier, 10 Mo, ouverture et téléchargement par lien de 60 s, échéance (carte de mutuelle…), suppression du fichier
- [x] Calendrier partagé : grille du mois (ordinateur), liste (mobile), rendez-vous avec rappel prédéfini, rappels libres, rappels du jour et prochains rendez-vous sur le tableau de bord
- [x] Invitation du second parent par lien (jeton dans le fragment `#`, jamais envoyé au serveur), réservée à l'adresse invitée, inscription puis retour sur l'invitation ; annulation ; retrait d'un parent ; quitter le foyer
- [x] Tâches partagées : assignation à un parent, échéance, en retard, temps réel
- [x] Correctif base : recréation du foyer sans conflit entre requêtes simultanées (migration 0011)
- [x] Tests : 10 unitaires, 10 navigateur (ordinateur et mobile)

Reportés en phase 6 : photo du bébé (bucket `baby-photos` prêt), écran du stock de lait maternel (schéma prêt), envoi d'e-mails (invitation, rappels).

## Phase 6 — finition

- [x] Export JSON des données du compte et du foyer (droit d'accès et portabilité), limité à 5 par heure
- [x] Suppression du compte : seul parent → foyer, données et fichiers effacés ; foyer partagé → l'autre parent garde les données et devient propriétaire (migration 0012)
- [x] Correctif base : l'effacement d'un compte échouait dès qu'il avait créé des données (déclencheurs d'auteur)
- [x] Politique de confidentialité et mentions légales (pages publiques, champs éditeur à compléter, aucune conformité revendiquée)
- [x] Photo du bébé (bucket privé `baby-photos`, type vérifié, lien signé de 5 min) ; stock de lait maternel (ajout, utilisation partielle, congélation, rejet, repères de conservation)
- [x] En-têtes de sécurité (CSP, HSTS, anti-iframe, permissions) ; limitation de débit en base (invitations, documents, photos, export, suppression)
- [x] Purge du journal d'audit (13 mois), fonction réservée au serveur
- [x] Audit d'accessibilité axe-core (WCAG 2.1 A/AA) sur 22 pages, ordinateur et mobile : contrastes corrigés, zone défilante accessible au clavier, libellés des rendez-vous
- [x] Mesures de performance locales (sans bridage réseau) : premier affichage < 0,2 s, aucun décalage de mise en page, ~300 Ko de JavaScript par page (430 Ko sur Statistiques)
- [x] Déploiement préparé : [DEPLOIEMENT.md](DEPLOIEMENT.md) — **non réalisé** (comptes et projets à créer par une personne habilitée)

- [x] Console d'administration : comptes (nouveau mot de passe, blocage, rôle administrateur, suppression) et toutes les tables (parcours, recherche, modification, suppression), journalisée, sans clé secrète

- [x] Trouver un soin : pédiatres libéraux (RPPS), centres de PMI et urgences pédiatriques ou générales (FINESS), recherche par ville, code postal ou position, rayon 5 / 10 / 15 / 20 / 30 km, import rejouable des données publiques (`npm run data:soins`) ; lieux en favori (cœur), partagés avec l'autre parent, et vue « Favoris du foyer » ; liste de villes pendant la saisie (clavier et souris)
- [x] Saisie vocale (« Dicter une activité » dans Saisie rapide) : dictée du navigateur ou phrase tapée, interprète français intégré sans service externe (`lib/voice/parse.ts` : 10 activités, heures, « il y a », plages, quantités, nombres en lettres), formulaire pré-rempli à confirmer ; micro autorisé par Permissions-Policy (`microphone=(self)`)
- [x] Saisie vocale dans Stocks (« Dicter un achat ou un stock ») : achat (« 2 paquets de 50 couches taille 3 pour 32 euros chez Carrefour », date, montant, enseigne, économie), recomptage (« il reste 40 couches »), liste de courses (« ajoute des lingettes et du coton à la liste ») ; stock reconnu par catégorie, taille et nom, à choisir s'il est ambigu ; plusieurs opérations par phrase (`lib/voice/stock.ts`, `components/stock/stock-voice.tsx`)
- [x] Saisie vocale dans Santé (« Dicter une fiche santé ») : vaccins (noms courants, fait ou prévu), traitements (posologie, en cours ou arrêté), allergies, et toute autre phrase en note ; dates (« hier », « le 15 mars », « dans 2 semaines », « 3/11 ») ; une ou plusieurs fiches par phrase (`lib/voice/health.ts`, fenêtre commune `components/voice/voice-capture.tsx`)
- [x] Saisie vocale de plusieurs activités en une phrase (« À 7 h biberon de 150 ml et couche mixte ») : découpage sur les mots-clés et les liaisons (et, puis, virgule…), heure dite une fois valable pour toutes, liste à vérifier puis « Tout enregistrer » ; une activité incomplète reste à compléter
- [x] Photo facultative d'une couche (appareil photo ou galerie) : réduite dans le navigateur (1600 px, JPEG), fichier privé du foyer (`baby-photos`, colonne `baby_events.photo_path`, migration 0022), vignette et visionneuse dans l'historique, remplacée ou retirée à la modification, effacée avec l'activité ; indisponible en essai sans compte
- [x] Rapport de suivi en PDF (Statistiques et Santé → « Rapport PDF ») : 7, 14 ou 30 jours, synthèse, jour par jour, croissance ; généré sans dépendance (`lib/pdf/writer.ts`), période limitée à la naissance
- [x] Mode réseau (`npm run dev:reseau`) : tester depuis un téléphone sur le même Wi-Fi ; identifiant aléatoire de secours hors https
- [x] Essai sans compte : bouton « Essayer sans compte » (connexion, inscription), bandeau d'essai, création du compte en gardant les saisies ; ni invitation ni fichier pendant l'essai ; purge à 30 jours
- [x] Bouton « Essayer sans compte » retiré (connexion, inscription) et action `startTrial` supprimée ; connexions anonymes à laisser désactivées dans Supabase
- [x] Chronomètre de biberon : « Démarrer le chronomètre » dans la fenêtre Biberon, biberon en cours partagé dans le bandeau des chronomètres, quantité et type de lait demandés à l'arrêt, durée affichée dans l'historique ; durée facultative en saisie manuelle (migration 0023)
- [x] Mesure dans les activités (tuile « Mesure » du suivi : poids, taille, crâne) et suppression d'une mesure erronée dans Statistiques
- [x] Courbes de croissance façon carnet de santé : zones 3e–97e et 15e–85e percentiles, médiane (standards OMS 2006, `lib/growth/who-lms.ts` généré par `scripts/build-who-growth.mjs`), percentile de chaque mesure, âge corrigé jusqu'à 2 ans pour un bébé né avant terme
- [x] Repère de lait par jour (tableau de bord et Statistiques) : règle d'Appert de 7 jours à 6 mois selon le dernier poids, environ 500 ml après 6 mois (PNNS), présenté comme un ordre de grandeur
- [x] Biberons numérotés dans la journée (1er biberon, 2e biberon…) et prises d'un même biberon : « Plusieurs prises » à la saisie (heure et quantité de chaque prise, total calculé), « Noter une prise » pendant le chronomètre, dernière prise à l'arrêt ; détail des prises dans l'historique (`data.prises`, sans migration)
- [x] Historique : un résumé long reste tronqué au lieu d'élargir la page sur téléphone ; arrêt d'un chronomètre fiabilisé (message et fermeture dès la réponse du serveur)
- [x] Plus de chronomètre dans les fenêtres de saisie (biberon, tétée, sommeil) : tout se saisit à la main (heure, durée, quantité, prises) ; un chronomètre déjà lancé s'arrête encore depuis le bandeau
- [x] Traitements (migration 0024) : dans la fenêtre Médicament, médicaments fréquents en un geste (vitamine D, paracétamol…), traitement avec date de début et de fin (facultative), nombre de prises matin, midi et soir et leurs heures (8 h, 12 h, 19 h par défaut) ; prises du jour à noter, prochaine prise et délai ; prise notée = activité médicament reliée au traitement (une par moment et par jour)
- [x] ~~Tableau de bord : « Rappels importants » (médicament à donner, prochain médicament et dans combien de temps, boîte de lait périmée ou bientôt, boîte ouverte depuis presque 30 jours, promotions en favori qui commencent ou finissent dans 3 jours)~~ (retiré, voir plus bas)
- [x] Stocks : date de péremption et date d'ouverture d'une boîte (lait en poudre), affichées sur la carte du stock avec leur rappel
- [x] Fluidité : fonctions Vercel à Paris (vercel.json, à côté de la base Supabase), contexte de page en un seul appel (migration 0029), soignants lus en parallèle, zod retiré du code envoyé au navigateur ; mesure avec `npm run perf` (base « lointaine » simulée)
- [x] Mes soignants (migration 0027) : pédiatre, médecin, pharmacie, PMI saisis à la main (nom, adresse, téléphone, e-mail, notes), partagés par le foyer, en haut de « Trouver un soin »
- [x] Envoi par e-mail depuis sa messagerie : rapport PDF (Statistiques, Santé), carte mutuelle, ordonnances et documents ; destinataire choisi parmi Mes soignants, lu sur la photo d'un QR code (jsQR, sur l'appareil) ou collé ; lien signé valable 7 jours, ou fichier joint par le partage du téléphone
- [x] Lait infantile déduit à chaque biberon (migration 0028) : ml de biberon par boîte, fraction de boîte retirée et corrigée si le biberon change ; reste en boîtes et en ml
- [x] Consommation moyenne de couches et de lait infantile par jour, par 7 jours et par mois (Stocks, d'après le suivi des 30 derniers jours)
- [x] Rapport PDF : courbes de poids et de taille avec les zones de référence OMS
- [x] Comparateur unique (remplace les onglets couches, équipements et essentiels 0-2 ans, sans filtre par âge) : couches, lingettes, lait infantile, biberons, sérum ; marques préférées par produit, 3 au plus, partagées par le foyer (migrations 0030 et 0031) ; taille de couches d'après le poids ; meilleur prix et écarts en % ; 40 recherches AZ Labs par jour et par compte
- [x] (ancien) Comparateur : essentiels 0-2 ans par âge (catalogue, prix d'entrée, liens « Prix réels » vers idealo, leDénicheur et Google Shopping, liste de courses) ; prix en supermarché AZ Labs (couches, lingettes, laits, sérum ; GET /search, France, cache 6 h, 15 recherches par jour et par compte), actifs quand AZLABS_API_KEY est définie
- [x] AZ Labs : clé AZLABS_API_KEY définie dans Vercel, appel réel vérifié en ligne (couches)
- [x] AZ Labs : prix unitaire (couche, 100 lingettes, dose, kg ; lait liquide au litre à part), badge « Le moins cher », couches à la taille du bébé (pesée récente ou poids médian OMS)
- [x] Notifications (migration 0026) : repas et change : relance 10 min après l'heure prévue si rien n'est noté (plus de rappel avant), médicament 20 min avant chaque prise ; même application fermée (Web Push chiffré, tâche pg_cron chaque minute, une seule fois par personne et par rappel) ; réglage par appareil dans Paramètres (rappels au choix, notification d'essai, désactivation) et proposition sur l'accueil ; mise en service : README « Notifications »
- [x] Application installable (PWA) : manifeste (nom, icônes dont « maskable », raccourcis Suivi / Stocks / Santé), icône iPhone, bouton « Installer » (Android, Chrome, Edge) et explication en 3 gestes sur iPhone, service worker qui ne garde que les fichiers statiques publics (aucune page ni donnée privée en cache) et affiche « Hors ligne » sans réseau ; icônes régénérables par scripts/make-icons.mjs
- [x] Rapport PDF : section « Médicaments » (traitements de la période avec prises notées / prévues, puis les prises avec date, dose et type, 40 au plus)
- [x] Interface plus simple : menu du bas avec le nom de chaque rubrique, chiffres du jour juste sous la saisie rapide, tuiles plus compactes
- [x] Fenêtre Médicament : une fiche par médicament (photo, dose, rythme, heures, période, journée moment par moment) et « Donné » en un clic ; accueil : raccourcis « Médicaments en cours » dans la saisie rapide ; section « Rappels importants » retirée (les dates des boîtes restent sur la carte du stock)
- [x] Traitement (migration 0025) : rythme au choix (1 fois par jour au moment choisi, 2 fois matin et soir, matin-midi-soir, ou au détail), photo du médicament à la création (vignette dans la fenêtre Médicament et les rappels importants), heures vérifiées seulement entre les moments utilisés ; message clair si la base n'est pas à jour
- [x] Tableau de bord : « Saisie rapide » en premier
- [x] Tableau de bord : tuile Couches à côté du dernier repas ; compte à rebours du prochain repas et du prochain change (écart réglable par bébé dans son profil, sinon rythme habituel du bébé, sinon repère selon l'âge)
- [x] Foyer à plusieurs : prénom et rôle à l'invitation (parents, grands-parents, tante, oncle, frère ou sœur, marraine, parrain, nounou, baby-sitter, ami, autre à préciser), jusqu'à 8 membres ; droits on/off par domaine (suivi, santé, calendrier, stocks, budget, tâches, gestion) réglés depuis Famille et appliqués par la base ; menus et tableau de bord adaptés
- [x] Documents de santé rangés en onglets : Ordonnances, Analyses sanguines, Radio / écho, Carte mutuelle, Documents (comptes rendus, certificats) ; ajout d'un PDF, d'une image ou d'une photo prise avec le téléphone

### Après le MVP

- [ ] Annuaire de soins : mise à jour planifiée des données (RPPS hebdomadaire), horaires et disponibilité des urgences (non publiés en données ouvertes)

- [ ] Déployer (voir les bloquants de DEPLOIEMENT.md : HDS, mentions légales, envois de 10 Mo sur Vercel)
- [ ] Envoi d'e-mails (invitation, rappels), notifications
- [ ] Courbes de référence OMS
- [ ] Audit Lighthouse sur le site déployé, chargement différé des graphiques
