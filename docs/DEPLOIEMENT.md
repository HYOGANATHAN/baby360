# Déploiement

**Statut : non déployé.** Ce document prépare une mise en ligne sur des offres gratuites (Supabase Free, Vercel Hobby ou équivalent). Rien n'a été créé chez un hébergeur : la création des comptes, des projets et des secrets revient à une personne habilitée.

> **Avant toute ouverture au public**, voir la section « Bloquants » : les données de santé, les mentions légales et la vérification du stockage ne sont pas prêtes pour un usage réel.

## 1. Projet Supabase

1. Créer un projet (région UE recommandée, par exemple Francfort ou Paris si disponible). Noter l'URL du projet et la clé publiable (`anon` / `publishable`). **La clé `service_role` n'est jamais utilisée par l'application** : ne la mettez dans aucune variable du site.
2. Créer le schéma : sur un projet vide, exécuter **une fois** `supabase/deploy/schema.sql` dans l'éditeur SQL (toutes les migrations réunies, sans données de démonstration ; à regénérer avec `npm run db:bundle`). Pour les migrations suivantes, exécuter seulement les nouveaux fichiers de `supabase/migrations/`, dans l'ordre.
3. Annuaire de soins : lancer `npm run data:soins -- --no-load` en local, puis charger dans l'ordre `communes.csv`, `care_places.csv` et `care_sources.csv` de `supabase/deploy/care-data/` (éditeur de tables « Import data from CSV », ou `psql` avec `\copy`). À refaire à chaque mise à jour des sources (RPPS : chaque semaine ; FINESS : quelques fois par an). Sans ces données, la page « Trouver un soin » l'indique.
4. **Ne pas** exécuter `supabase/seed.sql` en production. Il ne crée rien si la base contient un compte réel, mais il est inutile hors démonstration.
5. Authentification → URL : renseigner l'URL du site (`Site URL`), et ajouter `https://<votre-domaine>/auth/confirm` aux URL de redirection autorisées.
6. Authentification → e-mails : la confirmation d'adresse est conseillée. L'expéditeur par défaut de Supabase est limité en volume : configurer un SMTP pour un usage réel.
7. Storage : les buckets privés `medical-documents` et `baby-photos`, ainsi que leurs politiques, sont créés par les migrations 0007 et 0010. **À vérifier sur le vrai projet** (voir section 3).
8. Essai sans compte : **retiré** (plus de bouton « Essayer sans compte »). Laisser **désactivé** Authentication → Sign In / Providers → « Allow anonymous sign-ins » : la clé publique permettrait sinon d'ouvrir des sessions anonymes hors du site. Si des essais existent encore, la purge reste possible :
   `select public.purge_anonymous_users(30);` (en tant que service_role, par exemple dans l'éditeur SQL).
9. Premier administrateur : s'inscrire sur le site, puis dans l'éditeur SQL : `update public.profiles set is_admin = true where id = (select id from auth.users where lower(email) = lower('votre.adresse@…'));`. Les suivants se nomment depuis la console `/admin`.
10. Journal d'audit : planifier la purge (13 mois) avec `select public.purge_audit_logs();`, réservée à `service_role`, par exemple avec l'extension `pg_cron` si elle est activée :
   `select cron.schedule('purge-audit', '0 3 * * 0', 'select public.purge_audit_logs()');`

## 2. Site (Vercel ou équivalent)

**Région** : `vercel.json` place les fonctions à Paris (`cdg1`), à côté de la base Supabase (eu-west-3, Paris). Sans ce réglage, Vercel les exécute à Washington (`iad1`) et chaque lecture en base traverse l'Atlantique. Si le projet Supabase change de région, adapter `regions` (Francfort : `fra1`, Irlande : `dub1`). Vérification : l'en-tête `X-Vercel-Id` d'une page dynamique se termine par `::cdg1::…`.

Variables d'environnement (toutes publiques ; aucune n'est un secret) :

| Variable | Valeur |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | clé publiable (ou `NEXT_PUBLIC_SUPABASE_ANON_KEY`) |
| `NEXT_PUBLIC_SITE_URL` | URL publique du site, sans `/` final (liens envoyés par e-mail) |

- Commande de construction : `npm run build` ; démarrage : `npm start` (géré par Vercel).
- Les en-têtes de sécurité (CSP, HSTS…) sont posés par `next.config.ts` à partir de `NEXT_PUBLIC_SUPABASE_URL` : **reconstruire le site** si cette URL change.
- Taille des envois : 11 Mo par requête (documents de 10 Mo). Vérifier la limite de corps de requête de l'hébergeur ; sur Vercel, les fonctions acceptent 4,5 Mo au plus. Pour des documents de 10 Mo, il faudra soit baisser la limite, soit envoyer le fichier directement du navigateur vers Supabase Storage. Ce point est **à trancher avant le déploiement sur Vercel**.

## 3. Vérifications après déploiement

1. Créer deux comptes de test (adresses fictives) dans deux foyers.
2. Rejouer les parcours e2e contre le site : `PLAYWRIGHT_BASE_URL` n'est pas encore pris en charge par `scripts/e2e.mjs` (il vise la pile locale). À défaut, vérifier à la main :
   - un document envoyé par A ne s'ouvre pas pour B (404) ; un faux PDF est refusé ;
   - la photo d'un bébé n'est visible que par son foyer ;
   - l'invitation par lien ne fonctionne que pour l'adresse invitée ;
   - l'export JSON ne contient que le foyer de l'utilisateur ;
   - la suppression du compte efface aussi les fichiers.
3. Contrôler les en-têtes, par exemple avec `curl -I https://<votre-domaine>/connexion` : `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options: DENY`.
4. Lancer `npm run test:db` en local avant chaque nouvelle migration.

## Bloquants pour un usage réel

| Sujet | Pourquoi |
| --- | --- |
| Hébergement de données de santé (HDS) | Les informations de santé d'un enfant ne peuvent pas être hébergées chez un prestataire non certifié HDS. L'application l'indique partout ; le module santé doit rester en démonstration. |
| Mentions légales et responsable du traitement | Les pages `/mentions-legales` et `/confidentialite` contiennent des champs « à compléter ». |
| Revue juridique (RGPD, AIPD) | La politique de confidentialité décrit le fonctionnement réel mais n'a pas été validée. |
| Politiques Storage | Vérifiées sur la pile locale seulement. |
| Envoi d'e-mails (invitations, rappels) | Non développé : les liens d'invitation se transmettent à la main. |
