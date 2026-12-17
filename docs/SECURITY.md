# Baby 360 — sécurité et confidentialité

> Baby 360 n'a fait l'objet d'**aucun audit** de sécurité ni de conformité RGPD. Ce document décrit les mesures en place, pas une certification.

## Mesures en place

**Secrets**
- Aucune clé ni mot de passe dans le code ; `.env*` est ignoré par Git (sauf `.env.example`, qui ne contient que des noms de variables).
- L'application n'utilise que la clé publiable Supabase. La clé `service_role` n'est jamais nécessaire.

**Authentification**
- Supabase Auth (e-mail + mot de passe). Mot de passe : 8 à 72 caractères, au moins une lettre et un chiffre.
- Session vérifiée côté serveur à chaque requête (`getClaims`), pas seulement dans le proxy.
- Messages d'erreur neutres (« e-mail ou mot de passe incorrect ») ; la demande de réinitialisation répond de la même façon que le compte existe ou non.
- Redirections après connexion limitées aux chemins internes.

**Autorisations**
- RLS sur toutes les tables ; rôle `anon` sans aucun droit ; privilèges par colonne (un utilisateur ne peut pas se donner `is_admin`, ni modifier son appartenance à un foyer).
- Isolation des foyers renforcée par des clés étrangères composites.
- Espace admin : rôle relu en base côté serveur à chaque page et chaque action (page 404 sinon, sans révéler que la page existe) et écriture du catalogue refusée par RLS.
- Favoris strictement personnels (RLS sur `user_id`).
- Liens vers les marchands : uniquement en `https://`, ouverts dans un nouvel onglet sans transmettre de référent (`noopener noreferrer nofollow`).
- Fonctions `SECURITY DEFINER` avec `search_path` vide ; droits d'exécution retirés par défaut puis accordés un à un.

**Fichiers**
- Espaces de stockage privés ; chaque fichier est rangé sous l'identifiant du foyer et n'est accessible qu'à ses membres (vérifié : un autre foyer ne peut ni lire, ni déposer, ni supprimer).
- Type réel contrôlé sur les premiers octets du fichier (PDF, JPEG, PNG, WebP), pas sur le nom ; 10 Mo au plus ; nom de fichier aléatoire.
- Ouverture par lien signé de 60 secondes, généré après relecture de la fiche avec les droits de l'utilisateur ; aucun lien public.

**Invitations**
- Jeton de 256 bits, stocké seulement sous forme d'empreinte, valable 7 jours, une fois, pour l'adresse invitée.
- Transmis dans le fragment de l'adresse (`#`) : il n'atteint jamais le serveur ni ses journaux ; page sans référent.
- Le lien n'est affiché qu'une fois, à la création ; aucun e-mail n'est envoyé par l'application.

**Pages santé**
- Avertissement sur chaque page santé : hébergement certifié (HDS) non en place, ne pas y mettre de données réelles.

**Traçabilité**
- Journal d'audit des modifications et suppressions (ancienne valeur conservée), visible uniquement par le foyer concerné.

**Vérification** : `npm run test:db` (68 tests), `npm test`, `npm run test:e2e`.

## Données de santé

Les informations de santé d'un enfant sont des données sensibles au sens du RGPD (article 9). Un usage réel imposerait notamment : hébergement certifié HDS en France, analyse d'impact (AIPD), consentement explicite, chiffrement et politique de conservation. **Ces conditions ne sont pas réunies** : l'application l'indique à l'inscription (case « données fictives » obligatoire) et sur chaque page d'authentification.

## Droits RGPD (phase 6)

- **Accès et portabilité** : Paramètres → « Télécharger mes données » ; JSON de toutes les tables du foyer, lu avec les droits de l'utilisateur (aucune donnée d'un autre foyer, aucune empreinte de jeton). Les fichiers ne sont pas inclus.
- **Effacement** : Paramètres → « Supprimer mon compte » (saisie de SUPPRIMER). Seul parent : les fichiers sont effacés d'abord par l'API Storage (en cas d'échec, rien n'est supprimé), puis le foyer, ses données et son journal. Foyer partagé : le compte part, l'autre parent garde les données et devient propriétaire. Vérifié en base (10 tests) et dans le navigateur.
- **Conservation** : journal d'audit 13 mois (`purge_audit_logs`, réservée à `service_role`, à planifier), compteurs anti-abus 24 h, invitations 7 jours.
- Pages publiques `/confidentialite` et `/mentions-legales` : elles décrivent le fonctionnement réel, ne revendiquent aucune conformité et signalent les champs à compléter.

## Essai sans compte

- **Retiré de l'interface** (bouton et action `startTrial` supprimés) ; les connexions anonymes doivent rester désactivées dans Supabase Auth. Le code ci-dessous reste en place pour un essai déjà ouvert (bandeau, création du compte) et les garde-fous en base restent actifs.
- Connexion anonyme de Supabase Auth : même RLS qu'un compte normal (un foyer à soi, invisible des autres).
- Limites tenues par la base, pas seulement par l'interface : aucune invitation (déclencheur, 42501), aucun envoi ni remplacement de fichier (politiques restrictives sur `storage.objects`).
- « Créer mon compte » ajoute e-mail et mot de passe au même identifiant : les saisies sont gardées. Adresse déjà utilisée : refus, sans fusion.
- Essais sans activité depuis 30 jours effacés par `purge_anonymous_users` (service_role, à planifier). Risque d'abus (création en masse) : limite par IP de Supabase et CAPTCHA conseillé.

## Console d'administration

- Rubriques « Utilisateurs » et « Données » de `/admin`, réservées aux comptes `is_admin` (404 pour les autres, refus 42501 en base).
- **Aucune clé `service_role` dans l'application** : tout passe par des fonctions `admin_*` (security definer, `search_path` vide) qui vérifient `is_admin()` et écrivent dans `audit_logs` (action, table, clé, noms des colonnes ; jamais les valeurs ni les mots de passe). Les administrateurs lisent ce journal.
- **Mots de passe** : jamais lisibles (bcrypt). L'administrateur en définit un nouveau (mêmes règles qu'à l'inscription) ; les sessions ouvertes du compte sont fermées.
- **Blocage** : `banned_until` à +100 ans (une valeur `infinity` fait planter Supabase Auth), sessions fermées, connexion refusée par Supabase Auth ; en base, un compte bloqué ne voit plus aucune donnée (`my_household_ids`, `is_admin`) dès sa requête suivante, et l'application le déconnecte.
- **Garde-fous** : un administrateur ne peut ni se bloquer, ni se retirer le rôle, ni se supprimer depuis la console ; suppression d'un compte confirmée par la saisie de son e-mail (fichiers du foyer effacés d'abord) ; le rôle admin ne se change pas par l'éditeur de tables ; journal d'audit et profils non supprimables par l'éditeur.
- **Éditeur de tables** : nom de table vérifié dans le catalogue PostgreSQL (tables publiques à clé primaire), identifiants entre guillemets, valeurs converties par `jsonb_populate_record` : pas d'injection SQL (testé). Contraintes, déclencheurs et clés étrangères restent appliqués. Colonnes `token`/`hash`/`secret`/`password` jamais renvoyées. Clés primaires et colonnes d'auteur non modifiables.
- Les fichiers (documents, photos) d'une ligne ou d'un foyer supprimés sont effacés du stockage (politique Storage réservée aux administrateurs : lecture et suppression, jamais d'envoi).
- Testé : 31 vérifications SQL (`npm run test:db`) et 3 parcours navigateur par format d'écran.

## Annuaire de soins

- Données publiques (FINESS, Annuaire Santé, communes), sans lien avec les comptes. Lecture réservée aux comptes connectés, écriture réservée à l'import (`postgres`).
- La recherche se fait dans la base : aucune requête vers un service tiers depuis l'application. Le lien « Voir sur la carte » ouvre OpenStreetMap dans un nouvel onglet (`noopener noreferrer`) avec les coordonnées du lieu, jamais celles de l'utilisateur.
- « Autour de moi » : la position du navigateur n'est demandée qu'au clic, arrondie à 0,01° (environ 1 km) avant d'être mise dans l'adresse de la page, et n'est jamais enregistrée en base.
- Favoris de lieux de soins : partagés par le foyer (mêmes règles que les autres tables du foyer, `my_household_ids()`), auteur imposé par la base, le nom enregistré est lu dans l'annuaire par le serveur, jamais fourni par le navigateur ; identifiant vérifié (format et existence) avant l'ajout.
- Le géocodage des cabinets (IGN) n'a lieu qu'à l'import et n'envoie que les adresses professionnelles publiques du RPPS.

## En-têtes et limites (phase 6)

- CSP : `default-src 'self'`, seule origine tierce le projet Supabase (API, temps réel, images signées), `frame-ancestors 'none'`, `object-src 'none'`, `form-action 'self'`. Aperçu du rapport PDF : pages dessinées en SVG par le serveur (textes échappés), affichées en images `blob:` (aucun script possible), sans cadre ni lecteur PDF. Les scripts en ligne de Next.js sont permis par `'unsafe-inline'` : une CSP à nonce rendrait toutes les pages dynamiques. Aucune violation relevée sur les 22 pages auditées.
- HSTS (production), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (caméra, micro, paiement coupés ; géolocalisation permise au site seul, pour « Autour de moi »), en-tête `X-Powered-By` retiré.
- Limitation de débit par utilisateur, comptée en base (commune à toutes les instances) : invitations 10/h, documents 30/h, photos 20/h, export 5/h, suppression 5/h.

## Envoi par e-mail

- Le site n'envoie aucun e-mail : il ouvre la messagerie de l'utilisateur (lien mailto:) avec un lien Supabase signé vers le fichier, valable 7 jours, créé seulement si la RLS autorise la lecture (domaine santé, et suivi pour le rapport). Toute personne qui reçoit le lien peut ouvrir le fichier jusqu'à son expiration : l'écran d'envoi le dit. Limite : 20 liens par heure et par compte.
- Les rapports envoyés sont rangés dans l'espace privé du foyer (`envois/`) et effacés après 7 jours lors d'un envoi suivant. Essai sans compte : envoi indisponible.
- Adresse lue sur un QR code : photo décodée sur l'appareil (lecteur du navigateur ou jsQR), rien n'est envoyé.
- Liens « Prix réels » des essentiels : simples liens sortants (nouvel onglet, noopener, noreferrer) avec les mots génériques du produit ; aucune donnée de l'utilisateur ni du bébé dans l'adresse.
- Codes-barres des stocks : la photo est décodée dans le navigateur (jamais envoyée). Recherche de la fiche par le serveur seulement (Open Food / Beauty / Products Facts, sans clé ni cookie, User-Agent générique sans donnée du compte) : seuls les chiffres du code partent ; 80 recherches par jour et par compte, cache 7 jours ; réponse vérifiée (textes bornés, image https d'un domaine Open Facts seulement, récupérée par le serveur, 150 Ko au plus, renvoyée en `data:`, la CSP reste sans origine tierce). Table `inventory_barcodes` : RLS par foyer et domaine « stocks », code de 8 à 14 chiffres, stock du même foyer (clé étrangère composée).
- Alertes de stock : `push_stock_alerts()` (secret de la tâche planifiée, comme `push_tick_data`) ne renvoie que les stocks sous leur seuil et les abonnements « stock » des personnes ayant le domaine « stocks » dans ce foyer.
- Dictée (Mistral AI, Voxtral) : active seulement si `MISTRAL_API_KEY` est définie (clé côté serveur, jamais exposée au navigateur). Route `/voix/transcription` : session requise, même origine (`Sec-Fetch-Site`), corps `audio/wav` PCM 16 kHz mono vérifié (en-tête, 30 s au plus), 150 phrases par jour et par compte. Seul l'audio part vers Mistral (serveurs en Europe), sans identifiant ; ni l'audio ni le texte ne sont conservés par Baby 360 ; texte renvoyé nettoyé (une ligne, sans balises, 300 caractères), puis interprété par l'application, rien n'est enregistré sans confirmation. Les conditions de conservation de Mistral pour son API s'appliquent.
- Prix en supermarché (AZ Labs) : appel serveur seulement, clé dans `AZLABS_API_KEY` (jamais exposée au navigateur) ; seuls les mots génériques du produit sont envoyés, une recherche par marque préférée du foyer, lue en base (« couches bébé pampers taille 2 » : la taille, jamais le poids du bébé), sans cookie ni consentement d'analyse ; réponse vérifiée (euros, liens https seulement) ; 40 recherches par jour et par compte, cache 6 h ; aucune recherche au simple affichage de la page.
- Marques préférées (`brand_preferences`) : une ligne par foyer et par produit, 1 à 3 marques (1 à 40 caractères, sans doublon, vérifiées par la base), RLS sur l'appartenance au foyer (membre non bloqué), auteur imposé par déclencheur ; l'application n'accepte que les marques de sa liste ; chaque marque compte pour une recherche dans la limite du jour.

## Notifications

- Web Push standard, sans dépendance : message chiffré pour l'appareil (RFC 8291, aes128gcm) et signé par le site (VAPID, RFC 8292). Le service de notification (Google, Apple, Microsoft, Mozilla) ne lit pas le contenu ; il contient seulement le prénom du bébé, l'heure prévue et, pour un médicament, son nom et sa dose.
- Le site n'envoie qu'aux services de notification connus, en HTTPS (`lib/push/endpoints.ts`) : une adresse enregistrée par un tiers ne peut pas viser un service interne. Vérifié à l'abonnement et à chaque envoi.
- La tâche planifiée (pg_cron de Supabase, chaque minute) appelle `/notifications/envoi` avec `CRON_SECRET` ; la base vérifie elle-même ce secret (empreinte dans le schéma `private`) avant de rendre les données utiles aux rappels. Aucune clé de service Supabase n'est donnée au site.
- Clés : `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (publique), `VAPID_PRIVATE_KEY` et `CRON_SECRET` (secrets, dans Vercel seulement), générées par `node scripts/notifications-keys.mjs` dans `.env.local` sans être affichées. Le secret de la tâche est gardé chiffré dans Vault côté Supabase.
- Notification d'essai limitée à 10 par heure et par compte. Un appareil désabonné (réponse 404 ou 410) est oublié.

## Reste à faire

| Sujet | Phase |
| --- | --- |
| Vérification des politiques Storage sur un vrai projet Supabase (vérifiées sur la pile locale) | au déploiement |
| Planification de la purge du journal d'audit chez l'hébergeur | au déploiement |
| Mentions légales et responsable du traitement (champs à compléter), revue juridique, AIPD | avant ouverture |
| CSP à nonce (supprimerait 'unsafe-inline' pour les scripts, au prix du pré-rendu) | après le MVP |
| Hébergement de données de santé (HDS) avant toute donnée médicale réelle | hors MVP |
