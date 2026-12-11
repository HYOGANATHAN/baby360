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

**Vérification** : `npm run test:db` (58 tests), `npm test`, `npm run test:e2e`.

## Données de santé

Les informations de santé d'un enfant sont des données sensibles au sens du RGPD (article 9). Un usage réel imposerait notamment : hébergement certifié HDS en France, analyse d'impact (AIPD), consentement explicite, chiffrement et politique de conservation. **Ces conditions ne sont pas réunies** : l'application l'indique à l'inscription (case « données fictives » obligatoire) et sur chaque page d'authentification.

## Reste à faire

| Sujet | Phase |
| --- | --- |
| Export des données du foyer (droit d'accès / portabilité) | 6 |
| Suppression du compte et des données (droit à l'effacement) | 6 |
| Durées de conservation, purge du journal d'audit | 6 |
| Politique de confidentialité et mentions légales | 6 |
| En-têtes de sécurité (CSP, etc.) | 6 |
| Limitation de débit applicative au-delà de celle de Supabase Auth | 6 |
| Vérification des politiques Storage sur un vrai projet Supabase (vérifiées sur la pile locale) | 6 |
| Hébergement de données de santé (HDS) avant toute donnée médicale réelle | hors MVP |
