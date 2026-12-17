# Baby 360

Application web gratuite, en français, qui réunit le suivi quotidien de bébé, les achats (comparateur, promotions, stocks, budget) et l'organisation du foyer (calendrier, tâches, second parent).

> **Démonstration.** Baby 360 n'est pas un dispositif médical et n'a pas fait l'objet d'un audit de conformité (RGPD, sécurité). N'y saisissez aucune donnée médicale réelle.

## État d'avancement

**Les 6 phases du MVP sont développées et testées en local** : socle technique, base sécurisée, authentification, profil bébé et photo, suivi quotidien, statistiques, temps réel, comparateurs, promotions, administration du catalogue, stocks, lait maternel, liste de courses, budget, dossier de santé, documents, calendrier, rappels, invitation du second parent, tâches partagées, export et suppression du compte, pages légales, en-têtes de sécurité, audit d'accessibilité. **L'application n'est pas déployée** et n'est pas prête pour des données réelles : voir [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md) et [docs/TASKS.md](docs/TASKS.md).

| Ce qui fonctionne | Ce qui n'est pas encore là |
| --- | --- |
| Inscription, connexion, mot de passe oublié, déconnexion | Déploiement (préparé, non réalisé) |
| Profil bébé (plusieurs bébés par foyer), photo privée | Hébergement certifié HDS : aucune donnée de santé réelle |
| Suivi : 10 types d'activités saisies à la main (biberon en plusieurs prises), historique modifiable | Rappels par e-mail (les notifications push, elles, sont en place) |
| Tableau de bord du jour, statistiques 1 / 7 / 30 jours, courbes de croissance | Envoi de l'invitation par e-mail (le lien est à transmettre soi-même) |
| Mise à jour en temps réel entre les deux parents | Courbes de référence OMS |
| Comparateur unique : couches, lingettes, lait infantile, biberons, sérum physiologique ; marques préférées par produit (3 au plus), partagées par le foyer ; taille de couches d'après le poids du bébé ; prix en supermarché AZ Labs classés au prix unitaire, liens idealo, leDénicheur et Google Shopping, liste de courses | |
| Promotions en cours (filtres, tri, expiration automatique) ; administration du catalogue | |
| Stocks : déduction automatique à chaque change et, pour le lait infantile, à chaque biberon ; autonomie en jours, alertes, recomptage ; consommation moyenne de couches et de lait par jour, 7 jours, mois | |
| Stocks : scan du code-barres en photo (fiche du produit, stock créé ou paquets ajoutés d'un geste), lingettes déduites à chaque change, utilisation notée à la main, alerte à 10 % du stock après le dernier achat ou au seuil choisi, notification « Stock bas » (voir « Stocks : code-barres et alertes ») | |
| Liste de courses partagée en temps réel, alimentée depuis les alertes ; budget mensuel et dépenses | |
| Dossier de santé (vaccins, traitements, allergies, notes) et documents privés (PDF, images, 10 Mo) | Mentions légales : champs à compléter par l'éditeur |
| Stock de lait maternel (réfrigérateur, congélateur, repères de conservation indicatifs) | |
| Export JSON des données, suppression du compte, politique de confidentialité | |
| Calendrier partagé, rappels dans l'application ; foyer jusqu'à 8 membres (papa, maman, proches) avec droits on/off par domaine, invitation par lien, retrait ; tâches partagées | |
| Trouver un soin : pédiatres, PMI, urgences pédiatriques, à 5–30 km (données FINESS et Annuaire Santé, `npm run data:soins`) ; « Mes soignants » (pédiatre, médecin, pharmacie saisis à la main) | Horaires des urgences (non publiés en données ouvertes) |
| Dictée : écoute jusqu'à une courte pause (30 s au plus), texte d'Android sans répétitions, phrases « 14:30 », « 38°5 », « couche sale », « dodo à 20 h » comprises | |
| Dictée transcrite par Mistral AI (Voxtral) quand `MISTRAL_API_KEY` est définie : même qualité sur iPhone, Android et ordinateur (voir « Dictée par Mistral AI ») | |
| Rapport de suivi PDF ouvert dans un aperçu de l'application, page par page sur tous les appareils (boutons Quitter, Enregistrer, Partager ; retour du téléphone et Échap ferment l'aperçu) | |
| Envoi par e-mail du rapport PDF (courbes de croissance OMS comprises), de la carte mutuelle ou d'une ordonnance : depuis sa messagerie, lien valable 7 jours ; adresse lue sur un QR code ou collée | Envoi d'e-mail par le site lui-même |
| Schéma complet (31 tables) avec RLS testée, jeu de démonstration local | |

La maquette HTML de l'application complète est dans [docs/maquette/baby360-maquette.html](docs/maquette/baby360-maquette.html) (s'ouvre directement dans un navigateur).

## Pile technique

Next.js 16 (App Router, Turbopack, Cache Components) · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui (Base UI) · Lucide · Recharts · Supabase (PostgreSQL, Auth, Storage, Realtime) · Zod · Vitest · Playwright.

## Démarrer

Prérequis : Node.js 20+ et, pour la base locale, Docker Desktop.

```powershell
npm install
```

### 1. Base de données Supabase

Au choix :

- **En local (gratuit, recommandé pour essayer)** : avec Docker Desktop lancé, `npm run supabase:start`. Le script démarre une pile Supabase minimale (base, Auth, API, Realtime) dans le projet Docker `baby360-local`, sur les ports 54421 (API) et 54422 (base), applique les migrations et le jeu de démonstration. `node scripts/local-keys.mjs` affiche les deux variables à mettre dans `.env.local`. Arrêt : `npm run supabase:stop`.
- **Annuaire de soins** (page Santé › Trouver un soin) : `npm run data:soins` télécharge les fichiers publics FINESS, Annuaire Santé et communes (environ 900 Mo lus, 60 Mo gardés dans `.data-cache/`), géocode les cabinets de pédiatrie avec l'IGN et charge la pile locale. Quelques minutes la première fois ; relancer ne retélécharge rien (`-- --refresh` pour mettre à jour).
- **En ligne** : créez un projet sur l'offre gratuite de [Supabase](https://supabase.com), puis appliquez les migrations (`npx supabase link` puis `npx supabase db push`, ou collez les fichiers dans l'éditeur SQL, dans l'ordre).

Dans Supabase › Authentication › URL Configuration, ajoutez `http://localhost:3000/auth/confirm` aux URL de redirection.

### 2. Variables d'environnement

```powershell
Copy-Item .env.example .env.local
```

Renseignez `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (la clé **publiable**, jamais la clé secrète). Sans ces variables, l'application affiche une page « Configuration requise » au lieu de simuler une connexion.

### 3. Lancer

```powershell
npm run dev
```

Comptes de démonstration (pile locale uniquement) : `demo@exemple.test` / `Demo-bebe-2026`, avec un bébé fictif « Lou » et 14 jours d'activités ; `admin@exemple.test` / `Admin-demo-2026` pour l'administration (catalogue, comptes des utilisateurs, données de toutes les tables). Le catalogue (marques, enseignes, prix, promotions) est entièrement inventé.

Pour donner le rôle administrateur à un compte (catalogue), dans l'éditeur SQL de Supabase : `update public.profiles set is_admin = true where id = '<uuid du compte>';`

## Tester sur un téléphone (même Wi-Fi)

```powershell
npm run dev:reseau
```

- La commande affiche l'adresse à ouvrir sur le téléphone, par exemple `http://192.168.1.20:3200` (le PC et le téléphone sur le même Wi-Fi). Sur le PC aussi, utiliser cette adresse plutôt que `localhost` dans ce mode.
- Arrêter d'abord `npm run dev:local` s'il tourne (même port 3200). `Ctrl+C` arrête tout.
- La pile Supabase locale reste liée à `127.0.0.1` ; un relais l'ouvre sur l'adresse Wi-Fi (port 54421) seulement pendant la session.
- Pare-feu Windows : autoriser Node.js sur les **réseaux privés** à la première demande (ports 3200 et 54421). Le Wi-Fi doit être déclaré « privé ».
- **Réseau de confiance uniquement** (Wi-Fi personnel, partage de connexion du téléphone) : la pile locale utilise les clés de développement publiques de Supabase. Un Wi-Fi d'entreprise ou public isole souvent les appareils ; il ne faut de toute façon pas y exposer la pile.
- Adresse imposée si la détection se trompe : `npm run dev:reseau -- 192.168.1.20`.

## Installer l'application sur le téléphone (PWA)

Baby 360 s'installe comme une application, depuis le site en ligne (HTTPS obligatoire, par exemple `https://baby360.vercel.app`) :

- **Android (Chrome, Edge)** : bouton **Installer** en haut de l'écran, ou menu du navigateur → « Installer l'application ».
- **iPhone (Safari)** : bouton **Installer**, qui rappelle les 3 gestes : Partager → « Sur l'écran d'accueil » → Ajouter.
- **Ordinateur (Chrome, Edge)** : bouton **Installer l'application** dans la colonne de gauche, ou icône d'installation dans la barre d'adresse.

L'application s'ouvre ensuite en plein écran depuis son icône. Sans réseau, elle affiche « Hors ligne » : les pages et les données ne sont jamais gardées sur l'appareil (seuls les fichiers statiques publics le sont). Le service worker n'est actif qu'en production (`npm run build` puis `npm start`, ou le site en ligne), pas avec `npm run dev`. Icônes : `node scripts/make-icons.mjs`.

## Annuaire des pédiatres sur le site en ligne

La page **Santé → Trouver un soin** lit l'annuaire public (pédiatres, PMI, urgences). Sur Supabase hébergé, il faut le charger une fois :

1. Sur le PC : `npm run data:soins -- --no-load` (fichiers dans `supabase/deploy/care-data/`, déjà présents s'ils datent de moins d'une semaine).
2. Supabase → **Table Editor**, pour chaque table dans cet ordre : `communes`, `care_places`, `care_sources` → menu « Insert » → **Import data from CSV** → choisir le fichier du même nom → « Import ».
3. Recharger la page Trouver un soin : la recherche par ville fonctionne.

Votre propre pédiatre (ou médecin, pharmacie) s'ajoute en haut de la même page avec **Ajouter un pédiatre** ; son e-mail sert ensuite à envoyer le rapport.

## Comparateur et prix en supermarché (AZ Labs)

**Achats → Comparateur** : on choisit un produit (couches, lingettes, lait infantile, biberons, sérum physiologique) et les prix de toutes les enseignes s'affichent (Leclerc, Auchan, Carrefour…), le meilleur en tête. Chaque produit a ses **marques préférées**, jusqu'à 3, enregistrées pour toute la famille (table `brand_preferences`, migrations 0030 et 0031) : une recherche part par marque, les offres sont fusionnées et classées ensemble ; une marque introuvable est signalée, et si aucune ne l'est, les autres marques s'affichent. Couches : taille conseillée d'après le poids du bébé, modifiable (T1 à T6). Lait : 1er âge, 2e âge ou croissance, conseillé selon l'âge. Les prix viennent de l'API d'AZ Labs ; sans clé, la page garde les liens vers idealo, leDénicheur et Google Shopping. Les anciennes adresses `/comparateur/essentiels` et `/comparateur/equipements` redirigent vers `/comparateur`.

0. Supabase, éditeur SQL : exécuter, dans l'ordre, `supabase/migrations/20270101000100_brand_preferences.sql` puis `supabase/migrations/20270102000100_brand_preferences_multi.sql` (sans elles, la page marche mais les marques ne s'enregistrent pas).

1. Sur https://azlabs.ai/account → **API Keys** : créer une clé (offre gratuite : 50 requêtes par jour, 250 par mois).
2. Vercel → projet → **Settings → Environment Variables** : ajouter `AZLABS_API_KEY` avec la clé (Production), puis **Deployments → Redeploy**. En local, l'ajouter vous-même dans `.env.local`, puis relancer `npm run dev`.
Les offres sont classées au prix unitaire (par couche, pour 100 lingettes, par dose, au kilo ; le lait liquide au litre, à part), la moins chère en tête « Meilleur prix », les autres avec leur écart en %, avec le logo de l'enseigne (`public/enseignes/`, sources dans `SOURCES.md` ; initiales pour une enseigne sans logo). Pour les couches, la taille conseillée est celle du bébé : d'après sa dernière pesée de moins de 30 jours, sinon le poids médian OMS à son âge ; les offres dont la plage de poids ne convient pas sont écartées.

3. La clé reste sur le serveur : seul le nom générique du produit est envoyé (avec la taille pour les couches, jamais le poids). Une recherche part quand on choisit un produit, des marques (une par marque), une taille ou une formule, après une courte pause (jamais à l'affichage de la page seule) ; les réponses sont gardées 6 heures, et chaque compte est limité à 40 recherches par jour, pour ménager le quota (50 par jour sur l'offre gratuite).

## Dictée par Mistral AI (Voxtral)

Sans clé, la dictée utilise la reconnaissance vocale du navigateur, inégale selon les téléphones. Avec une clé Mistral, Baby 360 enregistre la phrase lui-même (jusqu'à un court silence, 30 s au plus), l'envoie à son serveur, qui la fait transcrire par Voxtral en français avec le vocabulaire du suivi (biberon, tétée, Doliprane…), puis interprète le texte comme avant.

1. Sur https://console.mistral.ai → **API Keys** : créer une clé (service payant à la minute d'audio ; une phrase dure quelques secondes). Vous pouvez y fixer un plafond de dépenses.
2. Vercel → projet → **Settings → Environment Variables** : ajouter `MISTRAL_API_KEY` avec la clé (Production), puis **Deployments → Redeploy**. En local, l'ajouter vous-même dans `.env.local`, puis relancer `npm run dev`.
3. Facultatif : `MISTRAL_TRANSCRIBE_MODEL` pour un autre modèle que `voxtral-mini-latest`.

La clé reste sur le serveur (route `/voix/transcription`, comptes connectés seulement, 150 phrases par jour et par compte). Seul l'audio de la phrase part vers Mistral (serveurs en Europe), sans nom ni identifiant ; Baby 360 ne garde ni l'audio ni le texte. Si le service ne répond pas, la dictée du navigateur reprend au prochain appui sur le micro.

## Stocks : code-barres et alertes

0. Supabase, éditeur SQL : exécuter `supabase/migrations/20270103000100_stock_barcodes_alerts.sql` (migration 0032). Sans elle, la page Stocks marche comme avant, mais le scan, le seuil et les lingettes par change ne s'enregistrent pas.

- **Scanner un produit** (page Stocks) : photo du code-barres avec l'appareil photo du téléphone, ou chiffres tapés. La photo est lue sur le téléphone (lecteur intégré d'Android, sinon ZXing chargé à la demande) et n'est pas envoyée. Code inconnu du foyer : le serveur cherche la fiche dans Open Food Facts (laits), Open Beauty Facts (lingettes, soins) et Open Products Facts (couches), bases ouvertes sans clé (seuls les chiffres du code partent, cache 7 jours, 80 recherches par jour et par compte) ; le stock est créé pré-rempli (nom, catégorie, taille de couches, unités par paquet, ml de biberon par boîte de lait) ou le code est associé à un stock existant. Code déjà associé : le stock s'affiche, on ajoute les paquets achetés.
- **Consommation** : une couche à chaque change, les lingettes choisies à chaque change (2 par exemple), le lait à chaque biberon ; bouton **Utilisé** pour le reste (sérum, crème…).
- **Alerte** : par défaut quand le stock passe à 10 % de ce qu'il était après le dernier achat (88 couches → alerte à 9) ; les parents peuvent fixer leur propre seuil (Modifier le stock). « Stock bas » sur la carte, le tableau de bord et la liste de courses, et notification sur les appareils abonnés (réglage « Stock bas » dans Paramètres → Notifications), une fois par achat tant que le stock reste bas.

## Notifications (rappels repas, change, médicament)

Rappels envoyés même application fermée : repas et change : relance 10 min après l'heure prévue (celle de « Prochain repas » et « Prochain change ») si rien n'est noté ; médicament 20 min avant chaque prise d'un traitement. Chaque appareil les active dans **Paramètres → Notifications** (sur iPhone : application installée, iOS 16.4 ou plus).

Mise en service, une seule fois :

1. Supabase, éditeur SQL : exécuter la migration `supabase/migrations/20261228000100_push_notifications.sql`.
2. Sur le PC : `node scripts/notifications-keys.mjs` ajoute 4 variables à `.env.local` sans les afficher.
3. Vercel → Settings → Environment Variables : y copier `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` et `CRON_SECRET` depuis `.env.local`, puis redéployer.
4. Supabase, éditeur SQL : coller le contenu de `supabase/cron/rappels-notifications.sql`, y remplacer `<CRON_SECRET>` par la même valeur, exécuter (sans enregistrer le fichier modifié).
5. Vérifier : `select status_code, created from net._http_response order by created desc limit 5;` doit montrer des 200 chaque minute.

Arrêter : `select cron.unschedule('baby360-rappels');`.

## Tests

`npm run perf` mesure chaque page avec une base « lointaine » simulée (80 ms par requête, `--delay=` pour changer) et compte les allers-retours vers Supabase (`--trace=all` les liste).

| Commande | Contenu | Prérequis |
| --- | --- | --- |
| `npm test` | Tests unitaires (Vitest) : redirections, validation, navigation, fuseau de Paris, âge, saisie, statistiques | aucun |
| `npm run test:db` | Applique les migrations dans un PostgreSQL Supabase jetable et lance les tests de sécurité (RLS, isolation des foyers, invitations, stocks, effacement du compte, limites de débit…) | Docker |
| `npm run test:e2e` | Compile l'application pour la pile locale puis lance les parcours navigateur (Playwright, ordinateur et mobile) : authentification, profil bébé, saisie, modification, suppression, chronomètre, statistiques, croissance, temps réel entre deux sessions, isolation des foyers, comparateurs, promotions, favoris, administration du catalogue, stocks, liste de courses, budget, santé, envoi et ouverture de documents, calendrier, invitation entre deux navigateurs, tâches, lait maternel, photo, export, suppression du compte, en-têtes de sécurité, audit d'accessibilité axe-core (WCAG 2.1 AA) sur 22 pages | `npm run supabase:start`, Microsoft Edge |
| `npm run lint` / `npm run typecheck` | ESLint, TypeScript | aucun |

Les comptes créés par les tests sont fictifs (domaine `exemple.test`) et restent dans la pile locale. `npm run types:gen` régénère `types/database.ts` depuis la base locale.

## Documentation

- [docs/PRD.md](docs/PRD.md) — besoin produit
- [docs/MVP.md](docs/MVP.md) — périmètre du MVP
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — organisation du code
- [docs/DATABASE.md](docs/DATABASE.md) — schéma et règles métier en base
- [docs/SECURITY.md](docs/SECURITY.md) — sécurité, RGPD, limites
- [docs/TASKS.md](docs/TASKS.md) — avancement et backlog par phase
- [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md) — mise en ligne (préparée, non réalisée) et bloquants
